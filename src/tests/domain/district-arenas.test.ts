import { expect, test } from "bun:test";
import { districtArena, nearbyArena } from "../../domain/district-arenas";
import { isMistwoodPath, isMistwoodWalkable, isMistwoodWater, isReachPath, isReachWalkable, isReachWater, isTrailPath, isTrailWalkable, isTrailWater, Zone } from "../../domain/map";
import { applyTraining, Result, rivalWillCharge, species, TrainingAction as A, trainingDefaults } from "../../domain/progression";
import { districts, routeTo } from "../../domain/valley-map";

const team = { ...trainingDefaults, owned: 1, mossXp: 10 };
const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false };

test("each venue is walkable and has a single shared location for map, art and entry", () => {
    expect(districtArena(Zone.Farm)).toBeUndefined();
    for (const zone of [Zone.Willowbank, Zone.LanternReach, Zone.Mistwood]) {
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
    expect(rivalWillCharge({ turn: 1, arenaMode: districtArena(Zone.LanternReach)!.mode })).toBe(true);
    expect(rivalWillCharge({ turn: 1, arenaMode: 1 })).toBe(false);
    const wood = districtArena(Zone.Mistwood)!;
    const ordinary = applyTraining(team, A.Arena, -1, wood.opponent)!;
    const briar = applyTraining(team, A.DistrictArena, -1, wood.mode)!;
    expect(applyTraining(briar, A.Tactic, -1)!.lastDamage).toBeGreaterThan(applyTraining(ordinary, A.Tactic, -1)!.lastDamage);
});

test("wild creatures spawn on walkable nature tiles, never directly on roads or water", () => {
    for (const creature of species) {
        const [x, z] = creature.tile;
        if (creature.zone === Zone.Willowbank) {
            expect(isTrailWalkable(x, z)).toBe(true);
            expect(isTrailPath(x, z)).toBe(false);
            expect(isTrailWater(x, z)).toBe(false);
        } else if (creature.zone === Zone.LanternReach) {
            expect(isReachWalkable(x, z)).toBe(true);
            expect(isReachPath(x, z)).toBe(false);
            expect(isReachWater(x, z)).toBe(false);
        } else if (creature.zone === Zone.Mistwood) {
            expect(isMistwoodWalkable(x, z)).toBe(true);
            expect(isMistwoodPath(x, z)).toBe(false);
            expect(isMistwoodWater(x, z)).toBe(false);
        }
    }
});
