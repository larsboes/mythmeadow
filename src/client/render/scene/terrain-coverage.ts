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

/** A finished district raster sent to the coverage worker. */
export type CoverageJob = { id: number; bitmap: ImageBitmap };
/** Row spans for the job, or no spans when the worker could not read the raster. */
export type CoverageReply = { id: number; spans?: Uint16Array };

const offThreadSupported = () => typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" &&
    typeof createImageBitmap !== "undefined";

/**
 * Index only composited terrain, after the browser has had a chance to rasterize that source.
 * A worker reads a bitmap snapshot of the raster. A readback on the page can stall a frame far past
 * `coverageBudgetMs` in WebKit, because one band cannot stop partway. Without worker support, the
 * page reads the raster in bands.
 */
export function createCoverageQueue() {
    const scans = new WeakMap<SceneChunk, ReturnType<typeof scanTerrainCoverage>>();
    let candidates: readonly SceneChunk[] = [];
    let frame: number | undefined;
    let worker: Worker | undefined;
    let workerFailed = !offThreadSupported();
    let inFlight: { id: number; chunk: SceneChunk; width: number; height: number } | undefined;
    let nextId = 0;

    const needsScan = ({ canvas, coverage }: SceneChunk) => canvas.width > 0 && !coverage;

    function disableWorker() {
        worker?.terminate();
        worker = undefined;
        workerFailed = true;
        inFlight = undefined;
        schedule();
    }

    function receive({ data: { id, spans } }: MessageEvent<CoverageReply>) {
        if (inFlight?.id !== id) return;
        const { chunk, width, height } = inFlight;
        inFlight = undefined;
        if (!spans) return disableWorker();
        // A released or replaced raster keeps its camera crop.
        if (chunk.canvas.width === width && chunk.canvas.height === height) chunk.coverage = spans;
        schedule();
    }

    function scanOffThread(chunk: SceneChunk) {
        if (!worker) {
            worker = new Worker(new URL("./terrain-coverage.worker.ts", import.meta.url), { type: "module" });
            worker.addEventListener("message", receive);
            worker.addEventListener("error", disableWorker);
        }
        const id = ++nextId;
        const { width, height } = chunk.canvas;
        inFlight = { id, chunk, width, height };
        createImageBitmap(chunk.canvas).then((bitmap) => {
            if (inFlight?.id === id && worker) worker.postMessage({ id, bitmap } satisfies CoverageJob, [bitmap]);
            else bitmap.close();
        }, disableWorker);
    }

    function scanOnPage(chunk: SceneChunk) {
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
    }

    function update() {
        frame = undefined;
        if (document.hidden || inFlight) return;
        const chunk = candidates.find(needsScan);
        if (!chunk) return;
        const start = performance.now();
        if (workerFailed) scanOnPage(chunk);
        else {
            try {
                scanOffThread(chunk);
            } catch {
                disableWorker();
                return;
            }
        }
        if (traceScene) {
            const target = { district: chunk.district, tier: chunk.scale === 1 ? "full" : "reduced", urgent: false };
            sceneMeasure("terrain-slice", start, { first: target, last: target, done: !!chunk.coverage, coverage: true, worker: !workerFailed });
        }
        schedule();
    }

    function schedule() {
        if (frame === undefined && !inFlight && candidates.some(needsScan)) frame = requestAnimationFrame(update);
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

/** One horizontal slice of a district raster: draw `core`, sampled from a texture copied from `source`. */
export type TerrainBand = { core: TexelRect; source: TexelRect };

/**
 * Split a raster into row bands cropped to their ink. Each source rectangle adds `terrainFilterGuard`
 * rows above and below its core, so linear filtering at a seam reads the same texels as one texture.
 * Bands without ink in their source rows are left out.
 */
export function terrainBands(width: number, height: number, spans: Uint16Array, bandRows: number): TerrainBand[] {
    const guard = terrainFilterGuard;
    const bands: TerrainBand[] = [];
    for (let top = 0; top < height; top += bandRows) {
        const bottom = Math.min(height, top + bandRows);
        const rows = { left: 0, top: Math.max(0, top - guard), right: width, bottom: Math.min(height, bottom + guard) };
        const ink = cropTerrainCoverage(rows, spans);
        if (!ink) continue;
        bands.push({
            core: { left: ink.left, top, right: ink.right, bottom },
            source: { left: ink.left, top: rows.top, right: ink.right, bottom: rows.bottom },
        });
    }
    return bands;
}

/**
 * Row spans of a raster `factor` times larger than the scanned one, widened by `margin` texels on
 * every side. The full tier paints the same layers as the reduced tier, so its ink stays inside the
 * scaled spans of the reduced raster; the margin covers antialiasing at the smaller scale.
 */
export function scaleTerrainSpans(spans: Uint16Array, factor: number, width: number, height: number, margin: number) {
    const sourceRows = spans.length / 2;
    const scaled = new Uint16Array(height * 2);
    for (let y = 0; y < height; y++) {
        const first = Math.max(0, Math.floor((y - margin) / factor));
        const last = Math.min(sourceRows - 1, Math.floor((y + margin) / factor));
        let left = Infinity, right = -Infinity;
        for (let row = first; row <= last; row++) {
            const begin = spans[row * 2]!, end = spans[row * 2 + 1]!;
            if (begin === end) continue;
            left = Math.min(left, begin);
            right = Math.max(right, end);
        }
        if (right < left) continue;
        scaled[y * 2] = Math.max(0, Math.floor(left * factor) - margin);
        scaled[y * 2 + 1] = Math.min(width, Math.ceil(right * factor) + margin);
    }
    return scaled;
}
