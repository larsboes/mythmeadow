import { describe, expect, it } from "bun:test";
import {
    COTTAGE, FARM_GATE, FARM_SIZE, homeFarm, meadowFeatures, REACH_ENTRY, REACH_EXIT, treeNear,
    regions, SPAWN_TILES, suncrestRidge, TRAIL_GATE, WILLOW_EXIT, Zone,
} from "../../domain/map";
import { generateMeadowFoliage } from "../../domain/meadow-gen";
import { routeTo } from "../../domain/valley-map";

const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false };

describe("procedural meadow and glade generator", () => {
    it("is deterministic for a given seed and distinct across different seeds", () => {
        const base = {
            size: FARM_SIZE,
            arrival: SPAWN_TILES[0],
            targets: [FARM_GATE],
            isPath: homeFarm.isPath,
            isWater: homeFarm.isWater,
            reserved: [SPAWN_TILES[0], FARM_GATE],
            treeTarget: 20,
            bushTarget: 8,
        };
        const a1 = generateMeadowFoliage({ ...base, seed: 101 });
        const a2 = generateMeadowFoliage({ ...base, seed: 101 });
        const b = generateMeadowFoliage({ ...base, seed: 202 });
        expect(a1).toEqual(a2);
        expect(a1.trees).not.toEqual(b.trees);
    });

    it("keeps all generated trees and bushes off paths, water, and cottage clearance", () => {
        for (const [x, z] of [...homeFarm.trees, ...homeFarm.bushes]) {
            const tx = Math.floor(x), tz = Math.floor(z);
            expect(homeFarm.isPath(tx, tz)).toBe(false);
            expect(homeFarm.terrain.is(tx, tz, "water")).toBe(false);
            const nearCottage = tx < COTTAGE.x + COTTAGE.width + 1 && tx + 1 > COTTAGE.x - 1 &&
                tz < COTTAGE.z + COTTAGE.depth + 1 && tz + 1 > COTTAGE.z - 1;
            expect(nearCottage).toBe(false);
        }
        expect(homeFarm.trees.length).toBeGreaterThanOrEqual(20);
        expect(homeFarm.bushes.length).toBeGreaterThanOrEqual(10);
        expect(homeFarm.isWalkable(SPAWN_TILES[0][0], SPAWN_TILES[0][1])).toBe(true);
    });

    it("guarantees walkable routes across all generated valley districts", () => {
        expect(routeTo({ zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] },
            { zone: Zone.Farm, x: FARM_GATE[0], z: FARM_GATE[1] }, access)).toBeDefined();
        expect(routeTo({ zone: Zone.Willowbank, x: TRAIL_GATE[0], z: TRAIL_GATE[1] },
            { zone: Zone.Willowbank, x: WILLOW_EXIT[0], z: WILLOW_EXIT[1] }, access)).toBeDefined();
        expect(routeTo({ zone: Zone.LanternReach, x: REACH_ENTRY[0], z: REACH_ENTRY[1] },
            { zone: Zone.LanternReach, x: REACH_EXIT[0], z: REACH_EXIT[1] }, access)).toBeDefined();
        for (const region of regions) {
            expect(region.isWalkable(...region.arrival)).toBe(true);
            for (const [x, z] of region.trees) {
                expect(region.terrain.is(Math.floor(x), Math.floor(z), "open")).toBe(true);
            }
        }
        const start = { zone: Zone.Farm, x: SPAWN_TILES[0][0], z: SPAWN_TILES[0][1] };
        expect(routeTo(start, { zone: Zone.OrchardUplands, x: 19, z: 6 }, access)).toBeDefined();
        expect(routeTo(start, { zone: Zone.CloverHollow, x: 6, z: 18 }, access)).toBeDefined();
        expect(routeTo(start, { zone: Zone.HighlandPines, x: 4, z: 8 }, access)).toBeDefined();
        expect(routeTo(start, { zone: Zone.SuncrestRidge, x: 7, z: 6 }, access)).toBeDefined();
        expect(routeTo(start, { zone: Zone.WhisperingFen, x: 18, z: 6 }, access)).toBeDefined();
        expect(routeTo(start, { zone: Zone.BriarwoodVale, x: 5, z: 10 }, access)).toBeDefined();
        expect(routeTo(start, { zone: Zone.FrostpeakPass, x: 5, z: 6 }, access)).toBeDefined();
        // Verify cross-region loops (North <-> Northeast, Southwest <-> Willowbank).
        expect(routeTo({ zone: Zone.HighlandPines, x: 10, z: 10 }, { zone: Zone.SuncrestRidge, x: 14, z: 20 }, access)).toBeDefined();
        expect(routeTo({ zone: Zone.BriarwoodVale, x: 14, z: 19 }, { zone: Zone.Willowbank, x: 6, z: 11 }, access)).toBeDefined();
        // Verify impassable rocky hills exist and block movement.
        const hills = meadowFeatures(Zone.SuncrestRidge).filter((f) => f.kind === "hill");
        expect(hills.length).toBeGreaterThan(0);
        for (const hill of hills) expect(suncrestRidge.isWalkable(hill.tile[0], hill.tile[1])).toBe(false);
        // Verify waterfalls and nature interactions (trees, wood, seeds) are present.
        expect(regions[Zone.LanternReach]!.falls.some(({ toward }) => toward[1] === 1)).toBe(true);
        const [tx, tz] = homeFarm.trees[0]!;
        expect(treeNear(Zone.Farm, Math.floor(tx) + 1, Math.floor(tz))).toBeGreaterThanOrEqual(0);
    });
});
