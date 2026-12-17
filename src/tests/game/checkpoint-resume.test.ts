import { expect, test } from "bun:test";
import { knowsHomestead } from "../../client/storage/profile";
import { homesteadIntent, isHomesteadProgress } from "../../domain/homestead-save";
import { Zone } from "../../domain/map";
import { CROSSING, Stage } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { readCheckpoint } from "../../game/checkpoint";
import { legacyPersonal, personalFixture } from "../fixtures/personal";
import { graftCircle, home, legacySave, openRoom, openStoredRoom, willow, worldSave } from "./checkpoint-fixture";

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

// Districts grew south and east, so zone-local tiles saved before the growth keep their ground.
// These were border tiles of the 24-tile districts and of Willowbank's old south exit.
test.each([
    { zone: Zone.Willowbank, x: 6, z: 31 },
    { zone: Zone.Farm, x: 3, z: 23 },
    { zone: Zone.HighlandPines, x: 10, z: 23 },
    { zone: Zone.OrchardUplands, x: 23, z: 12 },
    { zone: Zone.CloverHollow, x: 23, z: 12 },
    { zone: Zone.LanternReach, x: 8, z: 25 },
])("a checkpoint saved before the districts grew resumes on its tile in zone $zone", async (resume) => {
    const room = await openRoom({ ...worldSave, resume }, true);
    try {
        room.tick();
        expect(room.position()).toMatchObject(resume);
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
