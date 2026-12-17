import { expect, test } from "bun:test";
import { districtTile } from "../../domain/valley-map";
import { enclosedGapTiles, isEnclosedGap } from "../../domain/world-gaps";

test("enclosed gaps are unowned tiles inside the valley", () => {
    const gaps = enclosedGapTiles();
    for (const [x, z] of gaps) expect(districtTile(x, z)).toBeUndefined();
    // Beyond the valley is cloud sea, never a gap.
    expect(isEnclosedGap(-100, -100)).toBe(false);
    // The one gap today lies between Home Farm, Clover Hollow, Briarwood Vale and Willowbank.
    // A new gap needs a visual check: its bordering districts fill it with forest (gap-forest.ts).
    const xs = gaps.map(([x]) => x), zs = gaps.map(([, z]) => z);
    expect([gaps.length, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([24, -3, -1, 28, 35]);
});
