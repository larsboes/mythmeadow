import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { levelFor, ROSTER_CAP, TRAINING_XP_CAP } from "../../domain/creature-roster";
import { emptyLegendaryProgress, legendaryVenues } from "../../domain/legendary";
import { SPAWN_TILES, Zone } from "../../domain/map";
import { Result, TrainingAction as A } from "../../domain/progression";
import { CreatureRandom, nextCreatureRoll } from "../../game/creature-random";
import { readTraining, writeRoster } from "../../game/creature-state";
import { farm } from "../../game/farm";
import { Action, Avatar, Incubation, Inventory, LegendaryRecord } from "../../game/schema";
import { speciesId } from "../fixtures/breeding";
import { legacyPersonal, personalFixture } from "../fixtures/personal";

const transport: Connection = { send() {}, close() {}, receive: () => [] };
const cases = legendaryVenues.map((venue, i) => ({ venue, name: venue.name,
    partner: ["cindernewt", "dewfin", "mosskip"][i]!, gateCompanion: ["bramblefox", "cindernewt", "dewfin"][i]!,
    seed: i === 0 ? 35 : 7, shiny: i === 0,
}));

test.each(cases)("$name requires its venue, advances every phase, and records one catch", async ({ venue, partner, gateCompanion, seed, shiny }) => {
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    const { world } = app;
    try {
        farm.onCreate?.(world);
        function join(slot: number) {
            const seat = world.create();
            farm.onJoin?.(world, seat, transport, slot as ClientId);
            world.storage(Inventory).selected.set(seat, 1);
            return seat;
        }
        const seat = join(0);
        const peer = join(1);
        const rng = world.resource(CreatureRandom);
        rng.seed = seed;
        nextCreatureRoll(world);
        const afterOneRoll = rng.seed;
        rng.seed = seed;
        let tick = 10;
        function act(as: number, ...values: number[]) {
            const record = { kind: "operation" as const, id: ++tick, tick, values };
            expect(farm.validateIntent(world, as, record)).toBe(true);
            farm.applyIntent(world, as, tick, [record]);
            return readTraining(world, as);
        }
        const xp = Array.from({ length: TRAINING_XP_CAP + 1 }, (_, i) => i).find((i) => levelFor(i) === venue.recommendedLevel)!;
        const lead = { species: speciesId(partner), xp, shiny: false };
        const gate = { species: speciesId(gateCompanion), xp, shiny: false };
        const roster = { entries: [lead, gate], activeSlot: 0 };
        const [x, z] = venue.tile;
        const atVenue = { zone: venue.zone, x, z };
        expect(act(peer, Action.LoadProfile, ...legacyPersonal).legendary).toEqual(emptyLegendaryProgress);
        expect(farm.validateIntent(world, seat, { kind: "operation", id: tick, tick, values: [A.Arena, venue.opponent] })).toBe(false);
        expect(act(seat, A.DistrictArena).result).toBe(Result.Idle);
        world.add(seat, Avatar, atVenue);
        writeRoster(world, seat, { entries: [lead], activeSlot: 0 });
        expect(act(seat, A.DistrictArena).result).toBe(Result.Idle); // Even a seat placed on the ring needs the gate.
        writeRoster(world, seat, roster);
        expect(act(seat, A.ClaimLegendary).legendary).toEqual(emptyLegendaryProgress);
        expect(act(seat, A.DistrictArena)).toMatchObject({ result: Result.Active, opponent: venue.opponent, phase: 0 });
        expect(act(seat, A.Catch).roster).toEqual(roster);
        for (let i = 0; i < 40 && readTraining(world, seat).result === Result.Active; i++) act(seat, A.Brace);
        expect(readTraining(world, seat)).toMatchObject({ result: Result.Lost, legendary: emptyLegendaryProgress });
        expect(act(seat, A.ClaimLegendary).roster.entries).toHaveLength(roster.entries.length);
        act(seat, A.Leave);
        writeRoster(world, seat, roster); // Retry at the recommended level, without loss XP.
        let state = act(seat, A.DistrictArena);
        let transitions = 0;
        for (let i = 0; i < 16 && state.result === Result.Active; i++) {
            const before = state;
            state = act(seat, A.Strike);
            const depleted = before.rivalStamina <= state.lastDamage;
            if (!depleted) {
                expect(state.phase).toBe(before.phase);
                expect(state.rivalStamina).toBe(before.rivalStamina - state.lastDamage);
                continue;
            }
            const next = venue.phases[before.phase + 1];
            if (next) {
                transitions++;
                expect(state).toMatchObject({ result: Result.Active, phase: before.phase + 1, rivalStamina: next.stamina,
                    lastReply: 0, rewardXp: 0, legendary: emptyLegendaryProgress });
                expect(act(seat, A.ClaimLegendary)).toEqual(state);
            } else {
                expect(state).toMatchObject({ result: Result.Won, rivalStamina: 0, legendary: { defeated: venue.bit, caught: 0 } });
            }
        }
        expect(transitions).toBe(venue.phases.length - 1);
        expect(state.result).toBe(Result.Won);
        expect(state.roster.entries).toHaveLength(2);
        expect(rng.seed).toBe(seed);
        expect(readTraining(world, peer).legendary).toEqual(emptyLegendaryProgress);
        const guestRules = farm.rules!(world, peer);
        expect(guestRules[1]!.get(peer)).not.toContain(LegendaryRecord);
        expect(guestRules[2]!.get(peer)).toContain(LegendaryRecord);

        world.add(seat, Avatar, { zone: 0 });
        expect(act(seat, A.ClaimLegendary)).toEqual(state);
        world.add(seat, Avatar, atVenue);
        const full = { entries: Array.from({ length: ROSTER_CAP }, () => lead), activeSlot: 0 };
        writeRoster(world, seat, full);
        expect(act(seat, A.ClaimLegendary)).toMatchObject({ roster: full, legendary: state.legendary });
        expect(rng.seed).toBe(seed);
        writeRoster(world, seat, state.roster);
        const claimed = act(seat, A.ClaimLegendary);
        expect(claimed.legendary).toEqual({ defeated: venue.bit, caught: venue.bit });
        expect(claimed.caughtTotal).toBe(state.caughtTotal + 1);
        expect(claimed.roster.entries).toEqual([...state.roster.entries, { species: venue.opponent, xp: 0, shiny }]);
        expect(rng.seed).toBe(afterOneRoll);
        expect(act(seat, A.ClaimLegendary)).toEqual(claimed);
        expect(rng.seed).toBe(afterOneRoll);
        act(seat, A.Leave);
        expect(act(seat, A.DistrictArena).result).toBe(Result.Idle);

        world.destroy(seat);
        const returning = join(0);
        const loaded = act(returning, Action.LoadProfile, ...personalFixture(claimed));
        expect(loaded).toMatchObject({ roster: claimed.roster, legendary: claimed.legendary, caughtTotal: claimed.caughtTotal });
        world.add(returning, Avatar, atVenue);
        expect(act(returning, A.ClaimLegendary)).toEqual(loaded);

        // Continue between the win and the catch keeps the claim open, and only at the ring.
        const later = join(2);
        expect(act(later, Action.LoadProfile, ...personalFixture(state)).legendary).toEqual({ defeated: venue.bit, caught: 0 });
        expect(act(later, A.ClaimLegendary).legendary).toEqual({ defeated: venue.bit, caught: 0 });
        world.add(later, Avatar, atVenue);
        expect(act(later, A.DistrictArena).result).toBe(Result.Idle);
        rng.seed = seed;
        expect(act(later, A.ClaimLegendary)).toMatchObject({ roster: claimed.roster, legendary: claimed.legendary, caughtTotal: claimed.caughtTotal });
        const trained = { ...loaded.roster, entries: loaded.roster.entries.map((entry) => ({ ...entry, xp: TRAINING_XP_CAP })) };
        writeRoster(world, returning, trained);
        const [homeX, homeZ] = SPAWN_TILES[0];
        world.add(returning, Avatar, { zone: Zone.Farm, x: homeX, z: homeZ });
        act(returning, Action.Breed, 0, 2);
        act(returning, Action.Breed, 2, 0);
        expect(world.get(returning, Incubation)).toBeUndefined();
    } finally {
        app.dispose();
    }
});
