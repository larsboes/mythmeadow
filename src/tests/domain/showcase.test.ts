import { expect, test } from "bun:test";
import { TICKS_PER_SECOND } from "../../domain/valley-events";
import { decodeDecor, encodeDecor, markDecor, SHOWCASE_TICKS } from "../../domain/map";

test("only a matching, visible furnishing can carry a timed showcase", () => {
    expect(SHOWCASE_TICKS / TICKS_PER_SECOND).toBe(600);
    const word = encodeDecor(0, 3, 4)!;
    expect(markDecor(0, word, word, 2, 17)).toEqual({ slot: 0, appearance: 2, until: 17 + SHOWCASE_TICKS });
    expect(markDecor(0, word, 134, 2, 17)).toBeUndefined();
    expect(decodeDecor(134)).toEqual({ kind: 0, name: "Warm Lantern", tile: [3, 4] });
    expect(markDecor(0, 134, 134, 2, 17)).toEqual({ slot: 0, appearance: 2, until: 17 + SHOWCASE_TICKS });
    expect(markDecor(0, 244, 134, 2, 17)).toBeUndefined();
    for (const word of [0, 99, 500, 134.5]) expect(markDecor(0, word, word, 2, 17)).toBeUndefined();
});
