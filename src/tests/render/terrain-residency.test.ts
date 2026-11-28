import { expect, test } from "bun:test";
import { nextMainTarget, rasterBytes, terrainEvictions } from "../../client/render/scene/terrain-residency";

test("terrain eviction uses raster bytes and LRU order, skipping visible and upcoming districts", () => {
    expect(rasterBytes({ width: 20, height: 10 })).toBe(800);
    const entries = [[0, 40], [1, 20], [2, 30], [3, 30]] as const;
    expect(terrainEvictions(entries, new Set([0, 3]), 90)).toEqual([1, 2]);
    expect(terrainEvictions(entries, new Set([0, 3]), 60)).toEqual([1, 2]);
    expect(terrainEvictions(entries, new Set([0, 3]), 100)).toEqual([1]);
    expect(terrainEvictions(entries, new Set(), 120)).toEqual([]);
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
