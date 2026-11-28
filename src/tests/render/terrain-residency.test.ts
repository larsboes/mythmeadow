import { expect, test } from "bun:test";
import { rasterBytes, terrainEvictions } from "../../client/render/scene/terrain-residency";

test("terrain eviction uses raster bytes and LRU order, skipping visible and upcoming districts", () => {
    expect(rasterBytes({ width: 20, height: 10 })).toBe(800);
    const entries = [[0, 40], [1, 20], [2, 30], [3, 30]] as const;
    expect(terrainEvictions(entries, new Set([0, 3]), 90)).toEqual([1, 2]);
    expect(terrainEvictions(entries, new Set([0, 3]), 60)).toEqual([1, 2]);
    expect(terrainEvictions(entries, new Set([0, 3]), 100)).toEqual([1]);
    expect(terrainEvictions(entries, new Set(), 120)).toEqual([]);
});
