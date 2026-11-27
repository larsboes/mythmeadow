import { expect, test } from "bun:test";
import { buildDistrictMasks, cardinalMask, createTileBitmask, hasBit } from "../../domain/terrain/bitmask";
import { groundTraits } from "../../domain/terrain/ground";
import { districts } from "../../domain/valley-map";

test("tile bitmask stores and queries bits in O(1) and computes cardinal neighbor masks", () => {
    const mask = createTileBitmask(5, (x, z) => (x === 2 && z >= 1 && z <= 3) || (z === 2 && x === 3));
    expect(hasBit(mask, 2, 2)).toBe(true);
    expect(hasBit(mask, 0, 0)).toBe(false);
    expect(hasBit(mask, -1, 2)).toBe(false);
    expect(hasBit(mask, 5, 2)).toBe(false);
    // Center (2,2) has N(1), E(2), S(4) => 7
    expect(cardinalMask(mask, 2, 2)).toBe(7);
    // Top tip (2,1) has S(4) => 4
    expect(cardinalMask(mask, 2, 1)).toBe(4);
});

test("district masks match terrain road, water, and walkability", () => {
    const farm = districts[0]!;
    const masks = buildDistrictMasks(farm.terrain);
    for (let z = 0; z < farm.size; z++) {
        for (let x = 0; x < farm.size; x++) {
            expect(hasBit(masks.walkable, x, z)).toBe(groundTraits[farm.terrain.kind(x, z)!].walk);
        }
    }
});
