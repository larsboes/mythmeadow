import { describe, expect, test } from "bun:test";
import { parseTerrain } from "../../domain/terrain/grid";
import { spanAt, spanStep, validateSpans, type Span } from "../../domain/terrain/spans";

// A gorge running north to south at x 2..3, level 0, between level-1 cliffs. The bridge crosses it on row 1.
const gorge = parseTerrain({
    rows: ["......", "......", "......", "......", "......", "......"],
    levels: ["110011", "110011", "110011", "110011", "110011", "110011"],
});
const bridge: Span = { axis: "x", line: 1, from: 1, to: 4, level: 1 };
const spans = [bridge];

describe("rope bridge spans", () => {
    test("the deck covers only the tiles between the end tiles", () => {
        expect(spanAt(spans, 2, 1)).toBe(bridge);
        expect(spanAt(spans, 3, 1)).toBe(bridge);
        expect(spanAt(spans, 1, 1)).toBeUndefined();
        expect(spanAt(spans, 4, 1)).toBeUndefined();
        expect(spanAt(spans, 2, 2)).toBeUndefined();
    });

    test("a walker climbs on from an end tile, crosses, and steps off the far end", () => {
        let at = spanStep(spans, { x: 1, z: 1 }, 1, 0);
        expect(at).toEqual({ x: 2, z: 1, deck: true });
        at = spanStep(spans, at!, 1, 0);
        expect(at).toEqual({ x: 3, z: 1, deck: true });
        expect(spanStep(spans, at!, 1, 0)).toEqual({ x: 4, z: 1 });
    });

    test("a walker on the deck can turn back but not step off sideways", () => {
        const deck = { x: 2, z: 1, deck: true };
        expect(spanStep(spans, deck, -1, 0)).toEqual({ x: 1, z: 1 });
        expect(spanStep(spans, deck, 0, 1)).toBeNull();
        expect(spanStep(spans, deck, 0, -1)).toBeNull();
    });

    test("the gorge floor walks under the bridge by the ground rules", () => {
        expect(spanStep(spans, { x: 2, z: 0 }, 0, 1)).toBeUndefined();
        expect(spanStep(spans, { x: 2, z: 1 }, 0, 1)).toBeUndefined();
        expect(spanStep(spans, { x: 3, z: 1 }, -1, 0)).toBeUndefined();
    });

    test("only an end tile on the span's line leads onto the deck", () => {
        expect(spanStep(spans, { x: 1, z: 0 }, 1, 1)).toBeUndefined();
        expect(spanStep(spans, { x: 2, z: 2 }, 0, -1)).toBeUndefined();
    });

    test("the authored bridge is valid, and bad bridges fail at import", () => {
        expect(() => validateSpans(spans, gorge, "Gorge")).not.toThrow();
        expect(() => validateSpans([{ ...bridge, to: 2 }], gorge, "Gorge")).toThrow("at least one deck tile");
        expect(() => validateSpans([{ ...bridge, level: 2 }], gorge, "Gorge")).toThrow("walkable ground at level 2");
        expect(() => validateSpans([{ axis: "x", line: 1, from: 0, to: 2, level: 1 }], gorge, "Gorge")).toThrow("walkable ground");
        expect(() => validateSpans([{ axis: "z", line: 0, from: 0, to: 3, level: 1 }], gorge, "Gorge")).toThrow("at or above its deck");
        expect(() => validateSpans([bridge, { ...bridge }], gorge, "Gorge")).toThrow("overlaps");
    });
});
