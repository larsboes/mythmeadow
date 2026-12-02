import { expect, test } from "bun:test";
import { breedResult, EGG_TICKS, hatch, HYBRIDS, incubate, rollShiny, SHINY_ODDS } from "../../domain/breeding";
import { activeWildSpawns, applyTraining, canBefriend, Result, TrainingAction, trainingDefaults } from "../../domain/progression";
import { species } from "../../domain/species";
import { Zone } from "../../domain/zone";
import { hybridCases, speciesId } from "../fixtures/breeding";

test("species IDs are append-only, and each hybrid has one parent's affinity and no wild spawn", () => {
    expect(species.map(({ key }) => key)).toEqual([
        "mosskip", "glowmoth", "cindernewt", "dewfin", "bramblefox", "starowl",
        "siltwhorl", "vesperloom", "kilntruffle", "kettleskate",
        "graftcairn", "rimefulcrum", "tidequorum",
        "cobblecoil", "bellstilt",
    ]);
    expect(HYBRIDS).toHaveLength(hybridCases.length);
    for (const [first, second, child] of hybridCases) {
        const a = speciesId(first), b = speciesId(second), id = speciesId(child);
        expect(breedResult(a, b)).toBe(id);
        expect(breedResult(b, a)).toBe(id);
        expect([species[a]!.affinity, species[b]!.affinity]).toContain(species[id]!.affinity);
        expect(species[id]!.zone).toBeUndefined();
        expect(species[id]!.tile).toBeUndefined();
        for (const zone of Object.values(Zone)) {
            expect(activeWildSpawns(zone).map(({ speciesIndex }) => speciesIndex)).not.toContain(id);
        }
        expect(canBefriend(trainingDefaults, id)).toBe(false);
        expect(applyTraining(trainingDefaults, TrainingAction.Befriend, id)).toBeUndefined();
        const fight = { ...trainingDefaults, opponent: id, result: Result.Active,
            roster: { entries: [{ species: a, xp: 0, shiny: false }], activeSlot: 0 } };
        expect(applyTraining(fight, TrainingAction.Catch, id)).toBeUndefined();
    }
});

test("unlisted and same-affinity crosses return the first species, not the second", () => {
    const mosskip = speciesId("mosskip"), bramblefox = speciesId("bramblefox"), starowl = speciesId("starowl");
    expect(breedResult(mosskip, bramblefox)).toBe(mosskip);
    expect(breedResult(bramblefox, mosskip)).toBe(bramblefox);
    expect(breedResult(mosskip, starowl)).toBe(mosskip);
    expect(breedResult(starowl, mosskip)).toBe(starowl);
});

test("shiny odds are source-specific, with a strict upper bound", () => {
    for (const source of ["catch", "hatch"] as const) {
        const odds = SHINY_ODDS[source];
        expect(rollShiny(source, odds / 2)).toBe(true);
        expect(rollShiny(source, odds)).toBe(false);
        expect(rollShiny(source, .99)).toBe(false);
    }
    expect(rollShiny("hatch", SHINY_ODDS.catch)).toBe(true);
});

test("hatch uses the exact deadline and a fixed shiny roll", () => {
    const egg = incubate([speciesId("mosskip"), speciesId("dewfin")], 12);
    expect(egg).toMatchObject({ laidTick: 12, hatchTick: 12 + EGG_TICKS });
    expect(hatch(egg, egg.hatchTick - 1, 0)).toBeUndefined();
    const newborn = { species: speciesId("siltwhorl"), xp: 0 };
    expect(hatch(egg, egg.hatchTick, 0)).toEqual({ ...newborn, shiny: true });
    expect(hatch(egg, egg.hatchTick + 1, SHINY_ODDS.hatch)).toEqual({ ...newborn, shiny: false });
});
