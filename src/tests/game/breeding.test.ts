import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time, type World } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { companionParts } from "../../client/views/companion-label";
import { EGG_TICKS } from "../../domain/breeding";
import { ROSTER_CAP } from "../../domain/creature-roster";
import { Result, TrainingAction } from "../../domain/progression";
import { Zone } from "../../domain/zone";
import { CreatureRandom } from "../../game/creature-random";
import { readRoster, writeRoster } from "../../game/creature-state";
import { farm, FarmSession } from "../../game/farm";
import { Action, Avatar, Incubation, type FarmClient } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { hybridCases, speciesId } from "../fixtures/breeding";
import { personalFixture } from "../fixtures/personal";

const trained = (key: string) => ({ species: speciesId(key), xp: 42, shiny: false });
const parents = [trained("mosskip"), trained("dewfin")];
const roster = { entries: parents, activeSlot: 0 };
const seed = 7; // The first Mulberry32 roll qualifies for hatch odds but not catch odds.

type Room = { world: World; seat: number; client: FarmClient; peerWorld: World; step(ticks?: number): void };
async function withRoom(run: (room: Room) => void) {
    let server!: World;
    const host = await local({ ...farm, onCreate(world) {
        server = world;
        farm.onCreate?.(world);
        world.resource(CreatureRandom).seed = seed;
    } }, { rooms: true, seed: 19, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const owner = await host.join(room.code, room.creator);
    const guest = await host.join(room.code);
    const apps = await Promise.all([owner, guest].map(({ plugin }) => createApp({ defaults: false, plugins: [plugin] })));
    try {
        const step = (ticks = 10) => {
            for (let i = 0; i < ticks; i++) {
                host.pump(Time.FIXED_DT);
                for (const { world } of apps) {
                    world.step(Time.FIXED_DT);
                    world.resource(FarmSession).client!.update();
                }
            }
        };
        step();
        const client = apps[0]!.world.resource(FarmSession).client!;
        client.chooseAppearance(0);
        step();
        const seat = [...server.query([Avatar])].find((eid) => server.get(eid, Avatar)!.slot === 0)!;
        run({ world: server, seat, client, peerWorld: apps[1]!.world, step });
    } finally {
        apps.forEach((app) => app.dispose());
        host.dispose();
    }
}

test("breed validates two distinct roster slots", () => {
    const validate = (...values: number[]) => validateFarmIntent({ kind: "operation", values: [Action.Breed, ...values] });
    expect(validate(0, 1)).toBe(true);
    for (const slots of [[0], [0, 0], [-1, 1], [0, ROSTER_CAP], [0, 1.5], [0, 1, 2]]) {
        expect(validate(...slots)).toBe(false);
    }
});

test("breeding refuses under-level parents, missing slots, active battles, and other locations", async () => {
    await withRoom(({ world, seat, client, step }) => {
        const entries = [parents[0]!, { ...parents[1]!, xp: 41 }, parents[1]!];
        client.loadProfile(personalFixture({ roster: { entries, activeSlot: 0 } }));
        step();
        expect(client.snapshot()!.training.roster.entries).toEqual(entries);
        const tryBreed = (a: number, b: number) => {
            client.breed(a, b);
            step();
            expect(world.get(seat, Incubation)).toBeUndefined();
        };
        tryBreed(0, 1);
        tryBreed(1, 2);
        tryBreed(0, ROSTER_CAP - 1);
        client.train(TrainingAction.Arena, parents[0]!.species);
        step();
        expect(client.snapshot()!.training.result).toBe(Result.Active);
        tryBreed(0, 2);
        client.train(TrainingAction.Leave);
        step();
        world.add(seat, Avatar, { x: 7 });
        tryBreed(0, 2);
        world.add(seat, Avatar, { zone: Zone.Willowbank, x: 3, z: 4 });
        tryBreed(0, 2);
        expect(client.snapshot()!.training.roster.entries).toEqual(entries);
    });
});

test.each([...hybridCases, ["starowl", "mosskip", "starowl"], ["bramblefox", "mosskip", "bramblefox"]] as const)(
    "%s + %s hatches %s on its deadline, never before", async (first, second, child) => {
        await withRoom(({ world, seat, client, peerWorld, step }) => {
            const original = { entries: [trained(first), trained(second)], activeSlot: 1 };
            client.loadProfile(personalFixture({ roster: original }));
            step();
            client.breed(0, 1);
            step();
            const egg = world.get(seat, Incubation)!;
            expect(egg).toMatchObject({ first: speciesId(first), second: speciesId(second) });
            expect(client.snapshot()!.egg?.parents).toEqual([egg.first, egg.second]);
            const guestViewOfOwner = [...peerWorld.query([Avatar])].find((eid) => peerWorld.get(eid, Avatar)!.slot === 0);
            expect(guestViewOfOwner).toBeDefined();
            expect(peerWorld.get(guestViewOfOwner!, Incubation)).toBeUndefined();
            client.breed(1, 0);
            step();
            expect(world.get(seat, Incubation)).toEqual(egg);

            step(egg.hatchTick - world.time.fixedTick - 1);
            expect(world.time.fixedTick).toBe(egg.hatchTick - 1);
            expect(world.get(seat, Incubation)).toEqual(egg);
            expect(readRoster(world, seat)).toEqual(original);
            expect(world.resource(CreatureRandom).seed).toBe(seed);
            step(1);
            expect(world.time.fixedTick).toBe(egg.hatchTick);
            expect(world.get(seat, Incubation)).toBeUndefined();
            const expected = { activeSlot: 1, entries: [...original.entries, { species: speciesId(child), xp: 0, shiny: true }] };
            expect(readRoster(world, seat)).toEqual(expected);
            step();
            expect(client.snapshot()!.egg).toBeUndefined();
            expect(client.snapshot()!.training.roster).toEqual(expected);
            expect(client.snapshot()!.training.caughtTotal).toBe(0);
        });
    },
);

test("a restored egg counts only its remaining ticks and a full roster holds it without a roll", async () => {
    await withRoom(({ world, seat, client, step }) => {
        const ticksLeft = EGG_TICKS / 4;
        const egg = { parents: [parents[0]!.species, parents[1]!.species] as const, ticksLeft };
        const full = { entries: Array.from({ length: ROSTER_CAP }, (_, i) => parents[i % parents.length]!), activeSlot: 0 };
        client.loadProfile(personalFixture({ roster: full, egg }));
        step();
        const incubation = world.get(seat, Incubation)!;
        expect(client.snapshot()!.egg).toEqual({ ...egg, ticksLeft: expect.any(Number) });
        expect(incubation.hatchTick - world.time.fixedTick).toBeLessThan(ticksLeft);
        step(ticksLeft + 80);
        expect(client.snapshot()!.egg).toEqual({ ...egg, ticksLeft: 0 });
        expect(readRoster(world, seat)).toEqual(full);
        expect(world.resource(CreatureRandom).seed).toBe(seed);
        // Make space in the test; removing or trading a creature is not exposed to players yet.
        writeRoster(world, seat, roster);
        step();
        expect(client.snapshot()!.egg).toBeUndefined();
        expect(client.snapshot()!.training.roster.entries).toEqual([...parents, { species: speciesId("siltwhorl"), xp: 0, shiny: true }]);
    });
});

test("an egg bred on the cottage path survives Continue and hatches into the roster", async () => {
    // The browser keeps personal progress through the same saver; a fresh room stands in for the restart.
    const profile: SavedProfile = {};
    await withRoom(({ world, seat, client, step }) => {
        client.loadProfile(personalFixture({ roster }));
        step();
        client.breed(1, 0);
        step();
        expect(client.snapshot()!.egg?.parents).toEqual([parents[1]!.species, parents[0]!.species]);
        expect(readRoster(world, seat)).toEqual(roster);
        step(EGG_TICKS / 4);
        const snapshot = client.snapshot()!;
        const own = snapshot.players.find(({ slot }) => slot === snapshot.ownSlot)!;
        createProgressSaver("homestead", profile, () => {}, () => {})(snapshot, own);
    });
    expect(profile.personal).toBeDefined();

    await withRoom(({ world, seat, client, step }) => {
        client.loadProfile(profile.personal!);
        step();
        const egg = client.snapshot()!.egg!;
        expect(egg.parents).toEqual([parents[1]!.species, parents[0]!.species]);
        expect(egg.ticksLeft).toBeGreaterThan(0);
        expect(egg.ticksLeft).toBeLessThanOrEqual(EGG_TICKS * 3 / 4);
        expect(readRoster(world, seat)).toEqual(roster);
        step(egg.ticksLeft + 20);
        expect(client.snapshot()!.egg).toBeUndefined();
        const entries = client.snapshot()!.training.roster.entries;
        expect(entries.slice(0, 2)).toEqual(parents);
        expect(entries[2]).toMatchObject({ species: speciesId("siltwhorl"), xp: 0 });
        const { name, tags } = companionParts(entries[2]!, 2);
        expect(name).toBe("Siltwhorl #3");
        expect(tags.slice(0, 2)).toEqual(["Lv. 1", "0 XP"]);
    });
});
