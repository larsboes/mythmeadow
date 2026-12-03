import { expect, test } from "bun:test";
import { homesteadIntent } from "../../domain/homestead-save";
import { FORAGE_SPOTS, regionLandmarks, Zone } from "../../domain/map";
import { CROSSING } from "../../domain/story";
import { checkpointPayload, readCheckpoint } from "../../game/checkpoint";
import { legacyPersonal } from "../fixtures/personal";
import { graftCircle, home, legacyGarden, legacySave, openRoom, openStoredRoom, willow, worldSave } from "./checkpoint-fixture";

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
