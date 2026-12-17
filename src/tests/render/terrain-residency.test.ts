import { expect, test } from "bun:test";
import {
    districtRasters, fullTierDistricts, groundInView, nextMainTarget, nextReducedTarget, rasterBytes, reducedTerrainBudget, reducedTerrainScale, terrainBudget,
} from "../../client/render/scene/terrain-residency";
import { Zone } from "../../domain/map";
import { CROSSING, Form, Stage } from "../../domain/story";
import { DEFAULT_ZOOM } from "../../client/render/scene/camera";
import { HEIGHT, LEVEL_HEIGHT, projectWorld, SX, SY, WIDTH } from "../../client/render/scene/projection";
import { districts, nearbyCrossingDistricts, valleyAccess, type DistrictCrossing } from "../../domain/valley-map";

test("the first walk excludes empty ground corners without losing the active district", () => {
    const halfWidth = WIDTH / (2 * DEFAULT_ZOOM), halfHeight = HEIGHT / (2 * DEFAULT_ZOOM);
    // The walk runs down the farm track and three tiles into Willowbank, which shows once it is this close.
    const seam = districts[Zone.Willowbank]!.origin[1], approach = 19.5;
    for (let z = 4.5; z <= seam + 3.5; z += .25) {
        const [x, y] = projectWorld(3.5, z);
        const visible = (district: number) => groundInView(district, x, y, halfWidth, halfHeight);
        expect(visible(Zone.Farm)).toBe(true);
        if (z >= seam - approach) expect(visible(Zone.Willowbank)).toBe(true);
        for (const id of [Zone.OrchardUplands, Zone.Coast, Zone.LanternReach]) expect(visible(id)).toBe(false);
    }
});

test("ground culling keeps the cloud fringe and the highest possible terrace at each corner", () => {
    for (const [id, { origin, size, terrain }] of districts.entries()) {
        for (const x of [0, size]) for (const z of [0, size]) {
            const [px, py] = projectWorld(origin[0] + x, origin[1] + z);
            expect(groundInView(id, px, py - terrain.maxLevel * LEVEL_HEIGHT - 20, 1, 1)).toBe(true);
            expect(groundInView(id, px - 5 * SX, py - 5 * SY, 1, 1)).toBe(true);
        }
    }
});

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

test("a stride pauses distant base bakes without delaying an upcoming crossing", () => {
    const ready = new Set([0, 1]);
    expect(nextReducedTarget([0, 1, 4], ready, 10, true)).toBe(4);
    expect(nextReducedTarget([0, 1], ready, 10, true)).toBeUndefined();
    expect(nextReducedTarget([0, 1], ready, undefined, true)).toBeUndefined();
    expect(nextReducedTarget([0, 1], ready, 10, false)).toBe(10);
    expect(nextReducedTarget([0, 1], ready, undefined, false)).toBe(2);
});

test("a change of heading reprioritizes visible exits without dropping other districts", () => {
    const crossings: DistrictCrossing[] = [
        { tile: [6, 5], step: [1, 0], district: 2 },
        { tile: [7, 5], step: [1, 0], district: 2 },
        { tile: [3, 5], step: [-1, 0], district: 3 },
    ];
    const view = [0, 1, 2, 3];
    expect([...fullTierDistricts(view, { x: 5, z: 5, direction: 1 }, crossings)]).toEqual([0, 2, 1, 3]);
    expect([...fullTierDistricts(view, { x: 5, z: 5, direction: 3 }, crossings)]).toEqual([0, 3, 1, 2]);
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
