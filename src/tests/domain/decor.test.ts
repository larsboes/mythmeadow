import { expect, test } from "bun:test";
import { decodeDecor, DECOR_ITEMS, encodeDecor, FARM_SIZE } from "../../domain/map";

test("every furnishing round-trips on every farm tile above the entire legacy range", () => {
    for (const [kind, { name }] of DECOR_ITEMS.entries()) {
        for (let x = 0; x < FARM_SIZE; x++) {
            for (let z = 0; z < FARM_SIZE; z++) {
                const word = encodeDecor(kind, x, z)!;
                expect(word).toBeGreaterThanOrEqual(1000);
                expect(decodeDecor(word)).toEqual({ kind, name, tile: [x, z] });
            }
        }
    }
});

test("legacy slots keep their decimal reading, including carries from two-digit coordinates", () => {
    const names = ["Warm Lantern", "Garden Bench", "Flower Planter", "Stone Arch"] as const;
    for (const [kind, name] of names.entries()) {
        for (let x = 0; x < 10; x++) {
            for (let z = 0; z < 10; z++) {
                expect(decodeDecor((kind + 1) * 100 + x * 10 + z)).toEqual({ kind, name, tile: [x, z] });
            }
        }
    }
    // Beyond the four original hundreds, the old renderer had no furnishing to draw.
    for (let word = 500; word < 1000; word++) expect(decodeDecor(word)).toBeUndefined();
});

test("invalid tiles cannot spill into a different decor field", () => {
    for (const n of [-1, 0.5, FARM_SIZE]) {
        expect(encodeDecor(0, n, 0)).toBeUndefined();
        expect(encodeDecor(0, 0, n)).toBeUndefined();
    }
    expect(encodeDecor(DECOR_ITEMS.length, 0, 0)).toBeUndefined();
    for (const word of [0, 0x010000 + FARM_SIZE, 0x010000 + FARM_SIZE * 256, 0xffffffff]) {
        expect(decodeDecor(word)).toBeUndefined();
    }
});
