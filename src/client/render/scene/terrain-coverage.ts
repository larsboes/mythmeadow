import { sceneMeasure, traceScene } from "../../scene-performance";
import type { SceneChunk } from "./terrain-chunk";

/** Exclusive bounds in source texels, not camera or backing-store pixels. */
export type TexelRect = { left: number; top: number; right: number; bottom: number };

// Keep readback scratch space proportional to a row band, not the whole district.
const rowsPerRead = 64;
/** Padding for the Canvas sampling kernel at the edge of a cropped blit. */
export const terrainFilterGuard = 2;

type CoverageSource = {
    canvas: Pick<HTMLCanvasElement, "width" | "height">;
    getImageData(x: number, y: number, width: number, height: number): Pick<ImageData, "data">;
};

/** Measure occupied row spans of a finished raster, one resumable read per advance. */
export function scanTerrainCoverage(context: CoverageSource) {
    const { width, height } = context.canvas;
    const spans = new Uint16Array(height * 2);
    let top = 0;
    return {
        spans,
        advance() {
            if (top === height) return true;
            const rows = Math.min(rowsPerRead, height - top);
            const { data } = context.getImageData(0, top, width, rows);
            for (let y = 0; y < rows; y++) {
                const start = y * width * 4 + 3;
                let left = 0, right = width;
                while (left < right && data[start + left * 4] === 0) left++;
                while (right > left && data[start + (right - 1) * 4] === 0) right--;
                const row = (top + y) * 2;
                spans[row] = left;
                spans[row + 1] = right;
            }
            top += rows;
            return top === height;
        },
    };
}

const coverageBudgetMs = 2;

/** Index only composited terrain, after the browser has had a chance to rasterize that source. */
export function createCoverageQueue() {
    const scans = new WeakMap<SceneChunk, ReturnType<typeof scanTerrainCoverage>>();
    let candidates: readonly SceneChunk[] = [];
    let frame: number | undefined;

    function update() {
        frame = undefined;
        if (document.hidden) return;
        const chunk = candidates.find(({ canvas, coverage }) => canvas.width && !coverage);
        if (!chunk) return;
        let scan = scans.get(chunk);
        if (!scan) {
            scan = scanTerrainCoverage(chunk.canvas.getContext("2d")!);
            scans.set(chunk, scan);
        }
        const start = performance.now();
        do {
            if (scan.advance()) {
                chunk.coverage = scan.spans;
                scans.delete(chunk);
                break;
            }
        } while (performance.now() - start < coverageBudgetMs);
        if (traceScene) {
            const target = { district: chunk.district, tier: chunk.scale === 1 ? "full" : "reduced", urgent: false };
            sceneMeasure("terrain-slice", start, { first: target, last: target, done: !!chunk.coverage, coverage: true });
        }
        schedule();
    }

    function schedule() {
        if (frame === undefined && candidates.some(({ canvas, coverage }) => canvas.width && !coverage)) {
            frame = requestAnimationFrame(update);
        }
    }

    return (painted: readonly SceneChunk[]) => {
        candidates = painted;
        schedule();
    };
}

/** Enclose the occupied rows within the view, preserving the original blit's sampling at ink edges. */
export function cropTerrainCoverage(bounds: TexelRect, spans: Uint16Array): TexelRect | undefined {
    const guard = terrainFilterGuard;
    let left = bounds.right, top = bounds.bottom, right = bounds.left, bottom = bounds.top;
    for (let y = bounds.top; y < bounds.bottom; y++) {
        const begin = spans[y * 2]!, end = spans[y * 2 + 1]!;
        if (begin === end || end + guard <= bounds.left || begin - guard >= bounds.right) continue;
        left = Math.min(left, begin - guard);
        right = Math.max(right, end + guard);
        top = Math.min(top, y);
        bottom = y + 1;
    }
    if (bottom <= top) return undefined;
    return {
        left: Math.max(left, bounds.left), top: Math.max(top - guard, bounds.top),
        right: Math.min(right, bounds.right), bottom: Math.min(bottom + guard, bounds.bottom),
    };
}
