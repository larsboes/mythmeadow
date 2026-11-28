import { expect, test } from "bun:test";
import { breedResult, canBreedCreature, EGG_TICKS, hatch, incubate } from "../../domain/breeding";
import { packCreature, ROSTER_CAP, TRAINING_XP_CAP } from "../../domain/creature-roster";
import { districtArena, nearbyArena } from "../../domain/district-arenas";
import { emptyLegendaryProgress, legendaryBits, legendaryVenues } from "../../domain/legendary";
import { SPAWN_TILES, Zone } from "../../domain/map";
import { decodePersonal, isPersonalProgress, personalFields } from "../../domain/personal-save";
import { activeWildSpawns, applyTraining, companionName, rivalWillCharge, TrainingAction as A, trainingDefaults } from "../../domain/progression";
import { species } from "../../domain/species";
import { districts, routeTo, valleyAccess } from "../../domain/valley-map";
import { legacyPersonal, personalFixture } from "../fixtures/personal";

const [x, z] = SPAWN_TILES[0];
const home = { zone: Zone.Farm, x, z };
const allGates = {
    ...valleyAccess({ stage: 0, channel: 0, form: 0, experience: 0, proposal: 0 }),
    reed: true, ridge: true, briar: true, ember: true, light: true, wake: true,
};

test.each(legendaryVenues)("$name is on existing walkable ground with no approach bypassing its gate", (venue) => {
    const { zone, tile: [x, z], gate } = venue;
    const position = { zone, x, z };
    expect(districtArena(zone)).toBe(venue);
    expect(districts[zone]!.isWalkable(x, z)).toBe(true);
    expect(routeTo(home, position, allGates)).toBeDefined();
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const tile = { zone, x: x + dx, z: z + dz };
        expect(nearbyArena(tile)).toBe(venue);
        expect(routeTo(home, tile, { ...allGates, [gate]: false })).toBeUndefined();
    }
});

test.each(legendaryVenues)("$name opponent is unevolved, never wild, and cannot breed or spar", ({ opponent, mode }) => {
    const creature = { species: opponent, xp: TRAINING_XP_CAP, shiny: false };
    const state = { ...trainingDefaults, roster: { entries: [{ ...creature, species: 0 }], activeSlot: 0 } };
    expect(companionName(opponent, 8)).toBe(species[opponent]!.name);
    expect(species[opponent]!.evolved).toBeUndefined();
    for (const zone of Object.values(Zone)) {
        expect(activeWildSpawns(zone, "rain", "starlight").map(({ speciesIndex }) => speciesIndex)).not.toContain(opponent);
    }
    expect(applyTraining(trainingDefaults, A.Befriend, opponent)).toBeUndefined();
    expect(applyTraining(state, A.Challenge, opponent)).toBeUndefined();
    expect(applyTraining(state, A.Arena, -1, opponent)).toBeUndefined();
    expect(canBreedCreature(creature)).toBe(false);
    expect(breedResult(opponent, 0)).toBeUndefined();
    expect(breedResult(0, opponent)).toBeUndefined();
    expect(hatch(incubate([opponent, 0], 0), EGG_TICKS, 0)).toBeUndefined();
    expect(isPersonalProgress(personalFixture({ egg: { parents: [0, opponent], ticksLeft: 0 } }))).toBe(false);
    expect(applyTraining(state, A.ClaimLegendary, -1, mode)).toBeUndefined();
});

test.each(legendaryVenues)("$name phases drive the charge cadence and reply strength", (venue) => {
    const state = { ...trainingDefaults, roster: { entries: [{ species: 0, xp: TRAINING_XP_CAP, shiny: false }], activeSlot: 0 } };
    const bout = applyTraining(state, A.DistrictArena, -1, venue.mode)!;
    for (const [phase, { stamina, attack, chargeEvery }] of venue.phases.entries()) {
        const live = { ...bout, phase, rivalStamina: stamina, turn: chargeEvery - 1 };
        expect(rivalWillCharge(live)).toBe(true);
        expect(rivalWillCharge({ ...live, turn: live.turn - 1 })).toBe(false);
        const after = applyTraining(live, A.Brace, -1)!;
        expect(after.lastReply).toBe(Math.ceil((7 + species[venue.opponent]!.rank + attack) / 3));
        expect(after.rivalStamina).toBe(stamina);
        expect(after.phase).toBe(phase);
    }
});

test("old profiles and tagged legendary progress round-trip without changing the roster or egg layout", () => {
    const old = decodePersonal(legacyPersonal);
    expect(old.legendary).toEqual(emptyLegendaryProgress);
    const compact = personalFixture(old);
    expect(isPersonalProgress(compact)).toBe(true);
    expect(decodePersonal(compact)).toEqual(old);

    const egg = { parents: [0, 3] as const, ticksLeft: EGG_TICKS };
    const oldWithEgg = personalFixture({ ...old, egg });
    expect(isPersonalProgress(oldWithEgg)).toBe(true);
    expect(decodePersonal(oldWithEgg)).toEqual({ ...old, egg });

    const [first, second] = legendaryVenues;
    const roster = { activeSlot: ROSTER_CAP - 1, entries: [
        ...Array.from({ length: ROSTER_CAP - 1 }, () => old.roster.entries[0]!),
        { species: first!.opponent, xp: 12, shiny: true },
    ] };
    const legendary = { defeated: first!.bit | second!.bit, caught: first!.bit };
    const current = personalFixture({ roster, egg, legendary });
    expect(current).toHaveLength(personalFields.indexOf("extraSeedsTag"));
    expect(isPersonalProgress(current)).toBe(true);
    expect(decodePersonal(current)).toMatchObject({ roster, egg, legendary });

    const defeatedOnly = personalFixture({ ...old, legendary: { defeated: legendary.defeated, caught: 0 } });
    expect(defeatedOnly.slice(0, compact.length)).toEqual(compact);
    expect(isPersonalProgress(defeatedOnly)).toBe(true);
    expect(decodePersonal(defeatedOnly).legendary).toEqual({ defeated: legendary.defeated, caught: 0 });
    const [tag] = defeatedOnly.slice(compact.length);
    expect(isPersonalProgress([...compact, tag, 0, first!.bit])).toBe(false);
    expect(isPersonalProgress([...compact, tag, legendaryBits + 1, 0])).toBe(false);
    expect(isPersonalProgress([...compact, tag, first!.bit, first!.bit])).toBe(false);
    expect(isPersonalProgress([...compact, tag, first!.bit])).toBe(false);
    expect(isPersonalProgress([...compact, packCreature(roster.entries.at(-1)!)])).toBe(false);
    expect(isPersonalProgress(personalFixture({
        roster: { activeSlot: 0, entries: [roster.entries.at(-1)!, roster.entries.at(-1)!] }, legendary,
    }))).toBe(false);
});
