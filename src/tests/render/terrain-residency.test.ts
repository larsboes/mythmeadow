import { expect, test } from "bun:test";
import {
    districtRasters, fullTierDistricts, nextMainTarget, rasterBytes, reducedTerrainBudget, reducedTerrainScale, terrainBudget,
} from "../../client/render/scene/terrain-residency";
import { Zone } from "../../domain/map";
import { CROSSING, Form, Stage } from "../../domain/story";
import { nearbyCrossingDistricts, valleyAccess, type DistrictCrossing } from "../../domain/valley-map";

test("full-tier budget follows camera and heading; the permanent reduced budget covers every district", () => {
    expect(rasterBytes({ width: 20, height: 10 })).toBe(800);
    const crossings: DistrictCrossing[] = [
        { tile: [7, 5], step: [1, 0], district: 2 },
        { tile: [7, 6], step: [1, 0], district: 2 },
        { tile: [3, 5], step: [-1, 0], district: 3 },
        { tile: [5, 7], step: [0, 1], district: 1 },
    ];
    const east = fullTierDistricts([0, 1], { x: 5, z: 5, direction: 1 }, crossings);
    const west = fullTierDistricts([0, 1], { x: 5, z: 5, direction: 3 }, crossings);
    expect([...east]).toEqual([0, 1, 2]);
    expect([...west]).toEqual([0, 1, 3]);
    expect(terrainBudget(east)).toBe(districtRasters[0]!.bytes + districtRasters[1]!.bytes + districtRasters[2]!.bytes);
    expect(terrainBudget(fullTierDistricts([0, 1]))).toBe(districtRasters[0]!.bytes + districtRasters[1]!.bytes);
    expect(reducedTerrainBudget).toBe(districtRasters.reduce((sum, { width, height }) =>
        sum + 4 * Math.ceil(width * reducedTerrainScale) * Math.ceil(height * reducedTerrainScale), 0));
});

test("a warp is warmed by facing its local exit, not its destination; a locked exit is excluded", () => {
    const [x, z] = CROSSING;
    const avatar = { zone: Zone.Farm, x, z };
    const story = { stage: Stage.Complete, form: Form.Reedwake, channel: 0, experience: 0, proposal: 0 } as const;
    const crossings = nearbyCrossingDistricts(avatar, valleyAccess(story), 7);
    const view = [Zone.Farm];
    expect(fullTierDistricts(view, { ...avatar, direction: 1 }, crossings).has(Zone.Willowbank)).toBe(true);
    expect(fullTierDistricts(view, { ...avatar, direction: 3 }, crossings).has(Zone.Willowbank)).toBe(false);
    const locked = nearbyCrossingDistricts(avatar, valleyAccess({ ...story, stage: Stage.Dusk }), 7);
    expect(fullTierDistricts(view, { ...avatar, direction: 1 }, locked).has(Zone.Willowbank)).toBe(false);
});

test("main-thread warming skips the in-flight worker target and still prioritizes urgent districts", () => {
    const ready = new Set([1]);
    expect(nextMainTarget([0, 1, 2], [3, 0], ready, 0)).toBe(2);
    expect(nextMainTarget([0, 1], [0, 3], ready, 0)).toBe(3);
    expect(nextMainTarget([0, 1], [0], ready, 0)).toBeUndefined();
    expect(nextMainTarget([0, 1], [0, 3], ready, undefined)).toBe(0);
});

test("comparison shots only warm districts whose worker ground is available", () => {
    const ready = new Set([1]);
    const waiting = (district: number) => district !== 3;
    expect(nextMainTarget([0, 1, 2], [3, 0], ready, 0, waiting)).toBe(3);
    expect(nextMainTarget([0, 1, 2], [], ready, 0, waiting)).toBeUndefined();
});
