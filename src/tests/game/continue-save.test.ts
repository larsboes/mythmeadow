import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local, type Game } from "@dylanebert/shallot/multiplayer";
import { knowsHomestead } from "../../client/storage/profile";
import { homesteadIntent, isHomesteadProgress, saveHomestead } from "../../domain/homestead-save";
import { FORAGE_SPOTS, regionLandmarks, SPAWN_TILES, TRAIL_GATE, Zone } from "../../domain/map";
import { CROSSING, Stage } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { checkpointPayload, readCheckpoint } from "../../game/checkpoint";
import { farm, FarmSession } from "../../game/farm";
import { withHomesteadPersistence } from "../../game/persistence";
import { legacyPersonal, personalFixture } from "../fixtures/personal";

const worldSave = saveHomestead({ garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
    town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 1, collectedForage: 0,
    market: 0, ferry: 0, story: { stage: Stage.Waiting, channel: 0, form: 0, experience: 0, proposal: 0 }, harvested: true });
const home = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
const willow = { zone: Zone.Willowbank, x: TRAIL_GATE[0], z: TRAIL_GATE[1] };
const graftCircle = { zone: 9, x: 21, z: 4 } as const; // Persisted Briarwood Vale zone ID.
const legacyGarden = [13, 0, 0, 0, 0];
const legacySave = [...legacyGarden, ...Array<number>(10).fill(0)];

const openRoom = (saved: unknown, owner: boolean) =>
    openStoredRoom({ saved: JSON.stringify(saved) ?? null }, owner);

async function openStoredRoom(record: { saved: string | null }, owner: boolean) {
    const writes: string[] = [];
    let claims = 0;
    const wrapper = withHomesteadPersistence(farm, () => {
        claims++;
        return { saved: record.saved, write: (data) => { record.saved = data; writes.push(data); } };
    }, () => 12345);
    let firstSeat = true;
    const game: Game = { ...wrapper, onAuth: undefined,
        // Exercise real room replication and persistence with a disposable identity, not credentials.
        onJoin(world, seat, connection, clientId) {
            wrapper.onJoin?.(world, seat, connection, clientId, owner && firstSeat ? "owner:fixture" : undefined);
            firstSeat = false;
        },
    };
    const host = await local(game, { rooms: true, seed: 31, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const apps: Awaited<ReturnType<typeof createApp>>[] = [];
    async function join(creator?: typeof room.creator) {
        const seat = await host.join(room.code, creator);
        const app = await createApp({ defaults: false, plugins: [seat.plugin] });
        apps.push(app);
        return Object.assign(() => app.world.resource(FarmSession).client!, { leave: () => seat.leave() });
    }
    const player = await join(room.creator).catch((error) => {
        host.dispose();
        throw error;
    });
    function tick() {
        for (let i = 0; i < 20; i++) {
            host.pump(Time.FIXED_DT);
            for (const app of apps) {
                app.world.step(Time.FIXED_DT);
                app.world.resource(FarmSession).client?.update();
            }
        }
    }
    const position = () => {
        const snapshot = player().snapshot()!;
        return snapshot.players.find(({ slot }) => slot === snapshot.ownSlot)!;
    };
    return { player, position, join, tick, writes, claims: () => claims,
        close() { for (const app of apps) app.dispose(); host.dispose(); } };
}

test("Continue recognizes imported and legacy homesteads, not personal-only progress", () => {
    expect(knowsHomestead({ hasHomestead: true })).toBe(true);
    expect(knowsHomestead({ homestead: worldSave })).toBe(true);
    expect(knowsHomestead({ homestead: Array(15).fill(0) })).toBe(true);
    expect(knowsHomestead({ personal: Array(21).fill(0), homestead: { version: 2 } })).toBe(false);
});

test("stored checkpoints and room intents enforce the same homestead field ranges", () => {
    const malformed = { ...worldSave, story: { ...worldSave.story, stage: Stage.Complete + 1 } };
    expect(isHomesteadProgress(homesteadIntent(malformed)!)).toBe(false);
    expect(readCheckpoint(malformed)).toBeUndefined();
    expect(isHomesteadProgress([0x1_0000_0000, ...legacySave.slice(1)])).toBe(false);
    expect(readCheckpoint({ ...worldSave, pickups: false })).toBeUndefined();
    expect(readCheckpoint({ ...worldSave, town: { ...worldSave.town, cottage: null } })).toBeUndefined();
    expect(readCheckpoint({ ...worldSave, ferry: null, pickups: 1 })).toBeUndefined();
});

test.each([
    { type: "truncated JSON", raw: '{"version":2, "garden":[' },
    { type: "JSON null", raw: "null" },
    { type: "out-of-range world progress", raw: JSON.stringify({ ...worldSave, market: Market.Open + 1 }) },
])("an owner cannot replace a stored record with $type by opening an empty farm", async ({ raw }) => {
    const record = { saved: raw };
    await expect(openStoredRoom(record, true)).rejects.toThrow("Local client refused");
    expect(record.saved).toBe(raw);
    const temporary = await openStoredRoom(record, false);
    try {
        temporary.tick();
        temporary.player().chooseAppearance(0);
        temporary.tick();
        expect(temporary.player().snapshot()?.selected).toBe(true);
        expect(temporary.claims()).toBe(0);
        expect(record.saved).toBe(raw);
    } finally { temporary.close(); }
});

test.each([{ type: "owned", owner: true }, { type: "temporary", owner: false }])(
    "$type rooms accept a legacy import during the original seat's hydration", async ({ owner }) => {
        const room = await openRoom(undefined, owner);
        try {
            room.tick();
            room.player().loadHomestead(legacySave);
            room.player().chooseAppearance(0);
            room.tick();
            expect(room.player().snapshot()?.garden).toEqual(legacyGarden);
            expect(room.claims()).toBe(Number(owner));
        } finally { room.close(); }
    },
);

test("appearance selection closes the legacy import window", async () => {
    const room = await openRoom(undefined, true);
    try {
        room.tick();
        room.player().chooseAppearance(0);
        room.player().loadHomestead(legacySave);
        room.tick();
        expect(room.player().snapshot()?.garden).toEqual(worldSave.garden);
    } finally { room.close(); }
});

test("the legacy import window stays closed when slot zero is reused", async () => {
    const room = await openRoom(undefined, true);
    try {
        const guest = await room.join();
        room.tick();
        room.player().chooseAppearance(0);
        guest().chooseAppearance(1);
        room.tick();
        room.player.leave();
        const replacement = await room.join();
        room.tick();
        expect(replacement().snapshot()?.ownSlot).toBe(0);
        const writes = room.writes.length;
        expect(writes).toBeGreaterThan(0);
        replacement().loadHomestead(legacySave);
        replacement().chooseAppearance(2);
        room.tick();
        expect(guest().snapshot()?.garden).toEqual(worldSave.garden);
        expect(room.writes).toHaveLength(writes);
    } finally { room.close(); }
});

test("an owned room restores the exact safe tile and saves the owner's confirmed next step", async () => {
    const room = await openRoom({ ...worldSave, resume: willow }, true);
    try {
        room.tick();
        expect(room.position()).toMatchObject(willow);
        expect(room.player().snapshot()).toMatchObject({ harvested: true, discovered: 1 });
        room.player().chooseAppearance(0);
        room.tick();
        room.player().move(0, 1);
        room.tick();
        const next = { ...willow, z: willow.z + 1 };
        expect(room.position()).toMatchObject(next);
        expect(JSON.parse(room.writes.at(-1)!)).toMatchObject({ resume: next, writtenAt: 12345 });
        const guest = await room.join();
        room.tick();
        guest().chooseAppearance(1);
        room.tick();
        guest().move(0, 1);
        room.tick();
        expect(JSON.parse(room.writes.at(-1)!)).toMatchObject({ resume: next });
    } finally { room.close(); }
});

test("Continue checks the saved tile against the owner's restored creature roster", async () => {
    expect(Zone.BriarwoodVale).toBe(graftCircle.zone);
    const room = await openRoom({ ...worldSave, resume: graftCircle, writtenAt: 1 }, true);
    try {
        const guest = await room.join();
        room.tick();
        expect(room.position()).toMatchObject(home);
        guest().loadProfile([...legacyPersonal]);
        guest().chooseAppearance(1);
        room.tick();
        expect(room.position()).toMatchObject(home);

        room.player().loadProfile([...legacyPersonal]); // The older profile owns a Bramblefox.
        room.player().chooseAppearance(0);
        room.tick();
        expect(room.position()).toMatchObject(graftCircle);
        expect(room.writes).toEqual([]);
    } finally { room.close(); }
});

test.each([
    { timing: "without the gate ability", late: false }, { timing: "loaded after selection", late: true },
])("a profile $timing cannot restore a locked tile", async ({ late }) => {
    const room = await openRoom({ ...worldSave, resume: graftCircle }, true);
    try {
        room.tick();
        if (!late) room.player().loadProfile(personalFixture());
        room.player().chooseAppearance(0);
        room.tick();
        if (late) room.player().loadProfile([...legacyPersonal]);
        room.tick();
        expect(room.position()).toMatchObject(home);
    } finally { room.close(); }
});

test("a legacy homestead resaves and reloads with the same indexed garden, town, and trail progress", async () => {
    // Bits 0, 3 and 6 are discoveries; bits 0, 4 and 8 are collected forage.
    const legacy = [13, 21, 0, 33, 11, 134, 244, 356, 0, 1, 0, 1, 0, 0x49, 0x111];
    expect([0, 3, 6].map((index) => regionLandmarks[index]?.name)).toEqual([
        "The flood marker", "The lantern cairn", "Mistwood market well",
    ]);
    expect([0, 4, 8].map((index) => FORAGE_SPOTS[index]?.name)).toEqual([
        "Wild Chanterelle", "River Mint", "Starlight Truffle",
    ]);
    const progress = {
        garden: [13, 21, 0, 33, 11], decor: [134, 244, 356, 0],
        town: { bistro: 1, atelier: 0, greenhouse: 1, pavilion: 0, cottage: 0 },
        discovered: 0x49, collectedForage: 0x111,
    };
    const next = { ...home, x: home.x - 1 };
    const room = await openRoom(legacy, true);
    let written: string;
    try {
        room.tick();
        expect(room.player().snapshot()).toMatchObject(progress);
        expect(room.writes).toEqual([]);
        room.player().chooseAppearance(0);
        room.player().move(-1, 0);
        room.tick();
        expect(room.position()).toMatchObject(next);
        written = room.writes.at(-1)!;
        const checkpoint: unknown = JSON.parse(written);
        expect(checkpoint).toMatchObject({ ...progress, version: 2, resume: next, writtenAt: 12345 });
        expect(homesteadIntent(checkpoint)?.slice(0, legacy.length)).toEqual(legacy);
    } finally { room.close(); }

    const reloaded = await openStoredRoom({ saved: written }, true);
    try {
        reloaded.tick();
        expect(reloaded.player().snapshot()).toMatchObject(progress);
        expect(reloaded.position()).toMatchObject(next);
        reloaded.player().chooseAppearance(0);
        reloaded.tick();
        expect(reloaded.writes).toEqual([]);
    } finally { reloaded.close(); }
});

test.each([
    { name: "solo newer", solo: 2, server: 1, takesSolo: true },
    { name: "server newer", solo: 1, server: 2, takesSolo: false },
    { name: "tie", solo: 2, server: 2, takesSolo: false },
    { name: "untimed solo", solo: undefined, server: 1, takesSolo: false },
    { name: "untimed server", solo: 1, server: undefined, takesSolo: true },
    { name: "both untimed", solo: undefined, server: undefined, takesSolo: false },
] as const)("$name: the owner restores the winning checkpoint through LoadHomestead", async ({ solo, server, takesSolo }) => {
    const room = await openRoom({ ...worldSave, resume: graftCircle, writtenAt: server }, true);
    try {
        room.tick();
        const player = room.player();
        const local = readCheckpoint({ ...worldSave, harvested: false, town: { ...worldSave.town, cottage: 1 }, resume: home, writtenAt: solo })!;
        player.loadProfile([...legacyPersonal]);
        player.loadHomestead(checkpointPayload(local)!);
        player.chooseAppearance(0);
        room.tick();
        expect(room.position()).toMatchObject(takesSolo ? home : graftCircle);
        expect(player.snapshot()).toMatchObject({ harvested: !takesSolo, town: { cottage: Number(takesSolo) } });
        if (takesSolo) expect(JSON.parse(room.writes.at(-1)!)).toMatchObject({ writtenAt: 12345, resume: home, harvested: false });
        else expect(room.writes).toEqual([]); // Restore alone must not make the server checkpoint newer.
        const writes = room.writes.length;
        room.tick();
        expect(room.writes).toHaveLength(writes);
    } finally { room.close(); }
});

test("an untimed upload into an empty record restores only a reachable tile", async () => {
    const room = await openRoom(undefined, true);
    try {
        room.tick();
        const local = readCheckpoint({ ...worldSave, resume: { zone: Zone.Farm, x: CROSSING[0], z: CROSSING[1] } })!;
        room.player().loadHomestead(checkpointPayload(local)!);
        room.player().chooseAppearance(0);
        room.tick();
        expect(room.position()).toMatchObject(home);
        expect(room.player().snapshot()?.harvested).toBe(true);
        expect(JSON.parse(room.writes.at(-1)!)).toMatchObject({ writtenAt: 12345, resume: home });
    } finally { room.close(); }
});

test("a guest, invalid upload, and already selected owner cannot replace a checkpoint", async () => {
    const room = await openRoom({ ...worldSave, resume: willow, writtenAt: 1 }, true);
    try {
        const guest = await room.join();
        room.tick();
        const newer = checkpointPayload(readCheckpoint({ ...worldSave, harvested: false, resume: home, writtenAt: 2 })!)!;
        guest().loadHomestead(newer);
        const invalid = [...newer];
        invalid[invalid.length - 1] = 999; // Invalid ferry value.
        room.player().loadHomestead(invalid);
        room.player().chooseAppearance(0);
        room.tick();
        room.player().loadHomestead(newer);
        room.tick();
        expect(room.position()).toMatchObject(willow);
        expect(room.player().snapshot()?.harvested).toBe(true);
        expect(room.writes).toEqual([]);
    } finally { room.close(); }
});

test("legacy, malformed and locked checkpoints fall back without losing the homestead", async () => {
    for (const resume of [undefined, { zone: Zone.Farm, x: -1, z: 0 }, { ...willow, z: .5 },
        { zone: Zone.Farm, x: CROSSING[0], z: CROSSING[1] }]) {
        const room = await openRoom({ ...worldSave, resume }, true);
        try {
            room.tick();
            expect(room.position()).toMatchObject(home);
            expect(room.player().snapshot()).toMatchObject({ harvested: true, discovered: 1 });
        } finally { room.close(); }
    }
});

test("a legacy Willowbank checkpoint now inside the hamlet falls back without losing town progress", async () => {
    const room = await openRoom({ ...worldSave, town: { ...worldSave.town, atelier: 1 }, market: Market.Open,
        resume: { zone: Zone.Willowbank, x: 3, z: 2 } }, true);
    try {
        room.tick();
        expect(room.position()).toMatchObject(home);
        expect(room.player().snapshot()).toMatchObject({ town: { atelier: 1 }, market: Market.Open, harvested: true });
    } finally { room.close(); }
});

test("a temporary room never claims or writes the durable owner record", async () => {
    const room = await openRoom({ ...worldSave, resume: willow }, false);
    try {
        room.tick();
        room.player().chooseAppearance(0);
        room.tick();
        expect(room.position()).toMatchObject(home);
        expect(room.player().snapshot()?.harvested).toBe(false);
        expect(room.claims()).toBe(0);
        expect(room.writes).toEqual([]);
    } finally { room.close(); }
});
