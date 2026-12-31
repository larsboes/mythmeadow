import { expect, test } from "bun:test";
import { characters } from "../../domain/characters";
import { decodeDecor, encodeDecor, Zone } from "../../domain/map";
import { Action, Showcase } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { home, legacySave, openRoom, openStoredRoom, worldSave } from "./checkpoint-fixture";
import { reconnectFarm } from "./reconnect-farm";
import { steppedFarm } from "./stepped-farm";

test("show off accepts only a slot and a placed decor word, never an author or deadline", () => {
    const valid = (...args: number[]) => validateFarmIntent({ kind: "operation", values: [Action.ShowDecor, ...args] });
    expect(valid(0, 134)).toBe(true);
    expect(valid(3, 499)).toBe(true);
    for (const args of [[], [0], [-1, 134], [4, 134], [0.5, 134], [0, 0], [1, 500], [0, 134, 1]]) expect(valid(...args)).toBe(false);
});

test("a lantern at (10, 4) reaches a guest and survives reopening the homestead", async () => {
    const resume = { zone: Zone.Farm, x: 10, z: 4 };
    const record = { saved: JSON.stringify({ ...worldSave, resume }) };
    const room = await openStoredRoom(record, true);
    const lantern = { kind: 0, name: "Warm Lantern", tile: [10, 4] } as const;
    try {
        room.tick();
        expect(room.position()).toMatchObject({ x: resume.x, z: resume.z });
        const owner = room.player();
        owner.chooseAppearance(0);
        owner.placeDecor(0);
        room.tick();
        const guest = await room.join();
        room.tick();
        const word = guest().snapshot()!.decor[0]!;
        expect(decodeDecor(word)).toEqual(lantern);
        guest().chooseAppearance(1);
        guest().showDecor(0, word);
        room.tick();
        expect(owner.snapshot()?.showcase).toMatchObject({ slot: 0, appearance: 1 });
        expect(room.writes.length).toBeGreaterThan(0);
    } finally { room.close(); }

    const reopened = await openStoredRoom(record, true);
    try {
        reopened.tick();
        const snapshot = reopened.player().snapshot()!;
        expect(decodeDecor(snapshot.decor[0]!)).toEqual(lantern);
        expect(snapshot.showcase).toBeUndefined();
    } finally { reopened.close(); }
});

test("a guest finds Mira's lantern on arrival and moves the shared heart to Jun's bench", async () => {
    const room = await openRoom(undefined, true);
    try {
        room.tick();
        const owner = room.player();
        const named = (name: string) => characters.findIndex((character) => character.name === name);
        owner.chooseAppearance(named("Mira"));
        room.tick();
        owner.placeDecor(0);
        room.tick();
        owner.showDecor(0, owner.snapshot()!.decor[0]!);
        owner.move(-1, 0);
        room.tick();
        const join = await room.join();
        room.tick();
        const guest = join();
        /** The author's name and the furnishing's, as the hint on each seat reads them. */
        const hint = (client: typeof owner) => {
            const { showcase, decor } = client.snapshot()!;
            return showcase && [characters[showcase.appearance]!.name, decodeDecor(decor[showcase.slot]!)!.name];
        };
        for (const seat of [owner, guest]) expect(hint(seat)).toEqual(["Mira", "Warm Lantern"]);

        guest.chooseAppearance(named("Jun"));
        room.tick();
        guest.placeDecor(1);
        room.tick();
        // Placing a second piece marks nothing by itself.
        for (const seat of [owner, guest]) expect(hint(seat)).toEqual(["Mira", "Warm Lantern"]);
        const bench = guest.snapshot()!.decor.findIndex((word) => word && decodeDecor(word)!.name === "Garden Bench");
        guest.showDecor(bench, guest.snapshot()!.decor[bench]!);
        room.tick();
        for (const seat of [owner, guest]) {
            expect(hint(seat)).toEqual(["Jun", "Garden Bench"]);
            expect(seat.snapshot()!.decor.flatMap((word) => word ? [decodeDecor(word)!.name] : [])).toEqual(["Warm Lantern", "Garden Bench"]);
        }
    } finally { room.close(); }
});

test("a guest can replace a legacy furnishing's marker without changing the checkpoint", async () => {
    const room = await openRoom(undefined, true);
    try {
        room.tick();
        const owner = room.player();
        const legacy = [...legacySave];
        legacy[5] = 134;
        legacy[6] = 244;
        owner.loadHomestead(legacy);
        owner.showDecor(0, 134);
        owner.chooseAppearance(2);
        room.tick();
        expect(owner.snapshot()?.decor).toEqual([134, 244, 0, 0]);
        expect(owner.snapshot()?.showcase).toBeUndefined();
        const writes = room.writes.length;
        owner.showDecor(0, 134);
        room.tick();
        const join = await room.join();
        room.tick();
        const guest = join();
        expect(guest.snapshot()?.showcase).toMatchObject({ slot: 0, appearance: 2 });
        guest.chooseAppearance(1);
        guest.showDecor(2, 134);
        guest.showDecor(1, 134);
        room.tick();
        expect(owner.snapshot()?.showcase).toMatchObject({ slot: 0, appearance: 2 });
        guest.showDecor(1, 244);
        room.tick();
        expect(owner.snapshot()?.showcase).toMatchObject({ slot: 1, appearance: 1 });
        expect(guest.snapshot()?.showcase).toEqual(owner.snapshot()?.showcase);
        expect(room.writes).toHaveLength(writes);
        join.leave();
        room.tick();
        owner.move(-1, 0);
        room.tick();
        expect(owner.snapshot()?.showcase).toMatchObject({ slot: 1, appearance: 1 });
        expect(room.writes.length).toBeGreaterThan(writes);
        const saved: unknown = JSON.parse(room.writes.at(-1)!);
        expect(saved).toMatchObject({ decor: [134, 244, 0, 0] });
        expect(saved).not.toHaveProperty("showcase");
    } finally { room.close(); }
});

test("both clients lose the marker on room expiry, not the furnishing", async () => {
    const session = await steppedFarm(31);
    try {
        const { server, players, advance } = session;
        const owner = players[0]!;
        owner.chooseAppearance(2);
        const word = encodeDecor(0, home.x, home.z)!;
        owner.placeDecor(0);
        owner.showDecor(0, word);
        await advance();
        const until = owner.snapshot()!.showcase!.until;
        await advance(until - server.time.fixedTick - 1);
        expect(server.time.fixedTick).toBe(until - 1);
        expect([...server.query([Showcase])]).toHaveLength(1);
        for (const player of players) expect(player.snapshot()?.showcase).toMatchObject({ slot: 0, appearance: 2 });
        await advance(1);
        expect(server.time.fixedTick).toBe(until);
        expect([...server.query([Showcase])]).toHaveLength(0);
        await advance();
        for (const player of players) {
            expect(player.snapshot()?.showcase).toBeUndefined();
            expect(player.snapshot()?.decor[0]).toBe(word);
        }
    } finally { await session.dispose(); }
});

test("a showcase expires while the last seat is held for reconnect", async () => {
    const room = await reconnectFarm();
    try {
        const { server, player, step, holdAt } = room;
        player.chooseAppearance(0);
        player.placeDecor(0);
        step(16);
        const word = player.snapshot()!.decor[0]!;
        player.showDecor(0, word);
        step(16);
        const until = player.snapshot()!.showcase!.until;
        step(until - server.time.fixedTick - 1);
        expect([...server.query([Showcase])]).toHaveLength(1);
        expect(player.snapshot()!.showcase?.until).toBe(until);
        const resume = holdAt(until);
        const atDeadline = [...server.query([Showcase])].length;
        const snapshot = resume();
        expect(snapshot.decor[0]).toBe(word);
        step(16);
        expect(player.snapshot()!.showcase).toBeUndefined();
        expect({ atDeadline, resumed: snapshot.showcase }).toEqual({ atDeadline: 0, resumed: undefined });
    } finally { room.close(); }
});

test("only Home Farm can mark a piece and overwriting it clears the marker", async () => {
    const room = await openRoom({ ...worldSave, resume: home, decor: [134, 244, 356, 0] }, true);
    try {
        room.tick();
        const owner = room.player();
        owner.chooseAppearance(0);
        owner.travel(Zone.Willowbank);
        owner.showDecor(0, 134);
        room.tick();
        expect(owner.snapshot()?.zone).toBe(Zone.Willowbank);
        expect(owner.snapshot()?.showcase).toBeUndefined();
        owner.travel(Zone.Farm);
        owner.showDecor(0, 134);
        owner.placeDecor(1);
        room.tick();
        expect(owner.snapshot()?.showcase).toMatchObject({ slot: 0, appearance: 0 });
        owner.placeDecor(2);
        room.tick();
        expect(owner.snapshot()?.decor[0]).toBe(encodeDecor(2, home.x, home.z)!);
        expect(owner.snapshot()?.showcase).toBeUndefined();
    } finally { room.close(); }
});
