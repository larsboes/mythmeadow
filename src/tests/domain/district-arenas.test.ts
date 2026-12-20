import { expect, test } from "bun:test";
import { districtArena, nearbyArena } from "../../domain/district-arenas";
import { regions, Zone } from "../../domain/map";
import {
    applyTraining, arenaRematchNote, Result, rivalWillCharge, species, TrainingAction as A, trainingDefaults,
} from "../../domain/progression";
import { districts, routeTo } from "../../domain/valley-map";

const team = { ...trainingDefaults, roster: { activeSlot: 0, entries: [{ species: 0, xp: 10, shiny: false }] } };
const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false };

test("each venue is walkable and has a single shared location for map, art and entry", () => {
    expect(districtArena(Zone.Farm)).toBeUndefined();
    for (const zone of [Zone.Willowbank, Zone.LanternReach, Zone.Mistwood, Zone.HighlandPines]) {
        const venue = districtArena(zone)!;
        const [x, z] = venue.tile;
        const [arrivalX, arrivalZ] = districts[zone].arrival;
        expect(routeTo({ zone, x: arrivalX, z: arrivalZ }, { zone, x, z }, access)).toBeDefined();
        expect(nearbyArena({ zone, x, z })).toBe(venue);
        expect(nearbyArena({ zone, x: x + 1, z: z + 1 })).toBeUndefined();
    }
});

test("venue rules change bracing, the lunge schedule and tactics without replacing scaled sparring", () => {
    expect(applyTraining(team, A.DistrictArena, -1, 99)).toBeUndefined();
    expect(applyTraining(trainingDefaults, A.DistrictArena, -1, 2)).toBeUndefined();
    const willow = districtArena(Zone.Willowbank)!;
    const spar = applyTraining(team, A.Arena, -1, willow.opponent)!;
    const bank = applyTraining(team, A.DistrictArena, -1, willow.mode)!;
    expect(bank).toMatchObject({ result: Result.Active, opponent: willow.opponent, arenaMode: willow.mode });
    const tired = 8;
    const brace = applyTraining({ ...bank, stamina: tired }, A.Brace, -1)!;
    expect(brace.stamina).toBe(applyTraining({ ...spar, stamina: tired }, A.Brace, -1)!.stamina + 3);
    expect(applyTraining(bank, A.Catch, -1)).toBeUndefined();
    expect(rivalWillCharge({ ...trainingDefaults, turn: 1, arenaMode: districtArena(Zone.LanternReach)!.mode })).toBe(true);
    expect(rivalWillCharge({ ...trainingDefaults, turn: 1, arenaMode: 1 })).toBe(false);
    const wood = districtArena(Zone.Mistwood)!;
    const ordinary = applyTraining(team, A.Arena, -1, wood.opponent)!;
    const briar = applyTraining(team, A.DistrictArena, -1, wood.mode)!;
    expect(applyTraining(briar, A.Tactic, -1)!.lastDamage).toBeGreaterThan(applyTraining(ordinary, A.Tactic, -1)!.lastDamage);
});

test("the rematch note reports the resolved reply, including damage reduced by Brace", () => {
    const court = applyTraining(team, A.DistrictArena, -1, districtArena(Zone.Mistwood)!.mode)!;
    const finish = (turn: number) => applyTraining({ ...court, stamina: 1, turn }, A.Brace, -1)!;
    expect(arenaRematchNote(finish(1))).toBe("Turn 2: Bramblefox’s reply dealt 1 damage.");
    expect(arenaRematchNote(finish(2))).toBe("Turn 3: Bramblefox’s lunge dealt 4 damage.");
});

test("the closing lunge follows the venue and legendary phase", () => {
    for (const [zone, phase] of [[Zone.LanternReach, 0], [Zone.BriarwoodVale, 1]] as const) {
        const bout = applyTraining(team, A.DistrictArena, -1, districtArena(zone)!.mode)!;
        const loss = applyTraining({ ...bout, phase, turn: 1, stamina: 1 }, A.Strike, -1)!;
        expect(arenaRematchNote(loss)).toContain("lunge");
    }
});

test("only district arena losses get a rematch note", () => {
    const court = applyTraining(team, A.DistrictArena, -1, districtArena(Zone.Mistwood)!.mode)!;
    expect(arenaRematchNote(court)).toBeUndefined();
    expect(arenaRematchNote(applyTraining({ ...court, rivalStamina: 1 }, A.Strike, -1)!)).toBeUndefined();
    for (const action of [A.Challenge, A.Arena]) {
        const bout = applyTraining(team, action, 0, 0)!;
        const loss = applyTraining({ ...bout, stamina: 1 }, A.Strike, -1)!;
        expect(loss.result).toBe(Result.Lost);
        expect(arenaRematchNote(loss)).toBeUndefined();
    }
});

test("Cloudwatch Tarn's weather edge changes strike power only at the tarn", () => {
    const tarn = districtArena(Zone.HighlandPines)!;
    expect(tarn.rule).toBe("weather");
    const partner = (key: string) => ({ ...trainingDefaults,
        roster: { activeSlot: 0, entries: [{ species: species.findIndex(s => s.key === key), xp: 10, shiny: false }] } });
    const strike = (key: string, weather: "rain" | "petals" | "clear", mode = tarn.mode) => {
        const bout = applyTraining(partner(key), A.DistrictArena, -1, mode)!;
        return applyTraining(bout, A.Strike, -1, undefined, 0, undefined, weather)!.lastDamage;
    };
    expect(strike("dewfin", "rain") - strike("dewfin", "clear")).toBeGreaterThan(0);
    expect(strike("cindernewt", "rain")).toBeLessThan(strike("cindernewt", "clear"));
    expect(strike("glowmoth", "clear")).toBeGreaterThan(strike("glowmoth", "rain"));
    expect(strike("mosskip", "petals")).toBeGreaterThan(strike("mosskip", "clear"));
    // The same weather leaves the other venues alone.
    const reed = districtArena(Zone.Willowbank)!.mode;
    expect(strike("dewfin", "rain", reed)).toBe(strike("dewfin", "clear", reed));
});

test("wild creatures spawn on walkable nature tiles, never directly on roads or water", () => {
    for (const creature of species) {
        if (!creature.tile) continue;
        const [x, z] = creature.tile;
        const region = regions[creature.zone];
        if (!region) continue;
        expect(region.isWalkable(x, z)).toBe(true);
        expect(region.isPath(x, z)).toBe(false);
        expect(region.terrain.is(x, z, "water")).toBe(false);
    }
});
