import { expect, test } from "bun:test";
import { cropTerrainCoverage, scanTerrainCoverage, terrainFilterGuard } from "../../client/render/scene/terrain-coverage";

function scanned(width: number, height: number, ink: ReadonlyArray<readonly [number, number, number]>) {
    const reads: [number, number][] = [];
    const scan = scanTerrainCoverage({
        canvas: { width, height },
        getImageData(x, y, columns, rows) {
            expect(x).toBe(0);
            expect(columns).toBe(width);
            reads.push([y, rows]);
            const data = new Uint8ClampedArray(columns * rows * 4);
            for (const [px, py, alpha] of ink) {
                if (y <= py && py < y + rows) data[((py - y) * columns + px) * 4 + 3] = alpha;
            }
            return { data };
        },
    });
    while (!scan.advance()) { /* drain the same resumable reads as a finished bake */ }
    return { coverage: scan.spans, reads };
}

test("terrain coverage reads contiguous bands and retains even low-alpha and edge texels", () => {
    const width = 20, height = 151;
    const { coverage, reads } = scanned(width, height, [[5, 68, 1], [6, 69, 255], [19, 150, 128]]);
    expect(reads.length).toBeGreaterThan(1);
    let nextRow = 0;
    for (const [top, rows] of reads) {
        expect(top).toBe(nextRow);
        nextRow += rows;
    }
    expect(nextRow).toBe(height);
    expect(cropTerrainCoverage({ left: 0, right: width, top: 60, bottom: 80 }, coverage)).toEqual({
        left: 5 - terrainFilterGuard, right: 7 + terrainFilterGuard,
        top: 68 - terrainFilterGuard, bottom: 70 + terrainFilterGuard,
    });
    expect(cropTerrainCoverage({ left: 0, right: width, top: 150, bottom: height }, coverage)?.right).toBe(width);
    expect(cropTerrainCoverage({ left: 0, right: width, top: 0, bottom: 60 }, coverage)).toBeUndefined();
});

test("terrain crop never extends beyond the original viewport crop or removes its ink", () => {
    const ink = [[4, 8, 255], [10, 9, 1], [1, 10, 255], [19, 11, 4]] as const;
    const { coverage } = scanned(20, 20, ink);
    expect(cropTerrainCoverage({ left: 5, right: 12, top: 8, bottom: 11 }, coverage)).toEqual({
        left: 5, right: 12, top: 8, bottom: 11,
    });
    expect(cropTerrainCoverage({ left: 11, right: 13, top: 8, bottom: 10 }, coverage)?.left).toBe(11);
    expect(cropTerrainCoverage({ left: 13, right: 16, top: 8, bottom: 10 }, coverage)).toBeUndefined();
});
