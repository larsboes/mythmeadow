import { expect, test } from "bun:test";
import { scaleTerrainSpans, terrainBands, terrainFilterGuard } from "../../client/render/scene/terrain-coverage";

/** Row spans for a diamond of ink centred in a `size` square. */
function diamond(size: number) {
    const spans = new Uint16Array(size * 2);
    const half = size / 2;
    for (let y = 0; y < size; y++) {
        const reach = Math.round(half - Math.abs(y + .5 - half));
        spans[y * 2] = half - reach;
        spans[y * 2 + 1] = half + reach;
    }
    return spans;
}

test("bands cover every inked row once and crop the empty corners", () => {
    const size = 256;
    const bands = terrainBands(size, size, diamond(size), 32);
    expect(bands.map(({ core }) => [core.top, core.bottom])).toEqual(
        Array.from({ length: 8 }, (_, i) => [i * 32, i * 32 + 32]));
    const area = bands.reduce((sum, { source: s }) => sum + (s.right - s.left) * (s.bottom - s.top), 0);
    // A diamond keeps each band's widest row: about three quarters with eight bands.
    expect(area).toBeLessThan(size * size * .75);
    for (const { core, source } of bands) {
        expect(source.left).toBeLessThanOrEqual(core.left);
        expect(source.right).toBeGreaterThanOrEqual(core.right);
        expect(core.top - source.top).toBe(core.top === 0 ? 0 : terrainFilterGuard);
        expect(source.bottom - core.bottom).toBe(core.bottom === size ? 0 : terrainFilterGuard);
    }
});

test("a band keeps ink that is only within its guard rows, and empty bands are dropped", () => {
    const spans = new Uint16Array(64 * 2);
    spans[33 * 2] = 10;
    spans[33 * 2 + 1] = 20;
    const bands = terrainBands(64, 64, spans, 16);
    // Row 33 is in band 32..48 and within the guard of band 16..32.
    expect(bands.map(({ core }) => core.top)).toEqual([16, 32]);
    expect(bands[1]!.source.left).toBe(10 - terrainFilterGuard);
    expect(bands[1]!.source.right).toBe(20 + terrainFilterGuard);
});

test("scaled spans enclose the reduced ink with a margin on every side", () => {
    const spans = new Uint16Array(10 * 2);
    spans[4 * 2] = 3;
    spans[4 * 2 + 1] = 5;
    const scaled = scaleTerrainSpans(spans, 2, 20, 20, 2);
    const inked = [...Array(20).keys()].filter((y) => scaled[y * 2] !== scaled[y * 2 + 1]);
    expect(inked).toEqual([6, 7, 8, 9, 10, 11]);
    expect([scaled[8 * 2], scaled[8 * 2 + 1]]).toEqual([4, 12]);
    expect(scaleTerrainSpans(spans, 2, 11, 20, 2)[8 * 2 + 1]).toBe(11);
});
