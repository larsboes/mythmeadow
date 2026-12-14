import { Zone } from "../../../domain/map";
import { drawingCanvas } from "../canvas";
import { districtRock } from "./district-themes";
import type { SceneState } from "./projection";
import { paintFarmScenery, paintTrailScenery } from "./terrain";
import { terrainMetrics } from "./terrain-bake";
import type { TerrainChunk } from "./terrain-chunk";
import { paintTerraces } from "./terraces";

/** Zoom above which a viewport-local 4x vector terrain patch overlays the 1x district raster. */
export const detailZoomThreshold = 2.4;
const detailScale = 4;
const sliceBudgetMs = 4;
const padX = 64;
const padY = 48;

/** Round outwards so the patch covers fractional camera positions at every detail zoom. */
export function detailBounds(camX: number, camY: number, halfWidth: number, halfHeight: number) {
    const x = Math.floor(camX - halfWidth) - padX;
    const y = Math.floor(camY - halfHeight) - padY;
    return { x, y, worldW: Math.ceil(camX + halfWidth) + padX - x, worldH: Math.ceil(camY + halfHeight) + padY - y };
}

type PendingPatch = {
    district: number;
    x: number;
    y: number;
    worldW: number;
    worldH: number;
    canvas: HTMLCanvasElement;
    paint: Generator<unknown, void>;
};

function covers(patch: { district: number; x: number; y: number; worldW: number; worldH: number },
    district: number, camX: number, camY: number, halfWidth: number, halfHeight: number) {
    return patch.district === district &&
        patch.x <= camX - halfWidth && patch.x + patch.worldW >= camX + halfWidth &&
        patch.y <= camY - halfHeight && patch.y + patch.worldH >= camY + halfHeight;
}

/** Incrementally bake a 4x high-DPI terrain patch around the zoomed-in camera. */
export function createTerrainDetail(state: SceneState) {
    let ready: (TerrainChunk & { worldW: number; worldH: number }) | undefined;
    let pending: PendingPatch | undefined;
    let raf: number | undefined;

    function inDistrict<T>(district: number, work: () => T) {
        const { zone, localProjection, groundLift } = state;
        state.zone = district;
        state.localProjection = true;
        try { return work(); }
        finally {
            state.zone = zone;
            state.localProjection = localProjection;
            state.groundLift = groundLift;
        }
    }

    function cancelPending() {
        if (raf !== undefined) {
            cancelAnimationFrame(raf);
            raf = undefined;
        }
        if (pending) {
            const job = pending;
            pending = undefined;
            inDistrict(job.district, () => job.paint.return(undefined));
            job.canvas.width = 0;
        }
    }

    function step() {
        raf = undefined;
        const job = pending;
        if (!job) return;
        const start = performance.now();
        let done = false;
        while (!done && performance.now() - start < sliceBudgetMs) {
            done = inDistrict(job.district, () => Boolean(job.paint.next().done));
        }
        if (!done) {
            raf = requestAnimationFrame(step);
            return;
        }
        pending = undefined;
        if (ready) ready.canvas.width = 0;
        ready = {
            district: job.district, canvas: job.canvas, x: job.x, y: job.y, scale: detailScale,
            worldW: job.worldW, worldH: job.worldH,
        };
        state.invalidate();
    }

    function startBake(district: number, camX: number, camY: number, halfWidth: number, halfHeight: number) {
        cancelPending();
        const m = terrainMetrics[district];
        if (!m) return;
        const { x, y, worldW, worldH } = detailBounds(camX, camY, halfWidth, halfHeight);
        const { canvas, context } = drawingCanvas(worldW * detailScale, worldH * detailScale);
        context.scale(detailScale, detailScale);
        context.translate(m.x + m.pad - x, m.y - y);
        const scenery = district === Zone.Farm ? paintFarmScenery : paintTrailScenery;
        const paint = inDistrict(district, () => paintTerraces(state, context, [], scenery, districtRock(district)));
        pending = { district, x, y, worldW, worldH, canvas, paint };
        raf = requestAnimationFrame(step);
    }

    return {
        get(district: number, camX: number, camY: number, zoom: number, halfWidth: number, halfHeight: number): TerrainChunk | undefined {
            if (zoom <= detailZoomThreshold) {
                cancelPending();
                if (ready) {
                    ready.canvas.width = 0;
                    ready = undefined;
                }
                return undefined;
            }
            const readyCovers = ready && covers(ready, district, camX, camY, halfWidth, halfHeight);
            if (readyCovers && pending) cancelPending();
            if (!readyCovers && (!pending || !covers(pending, district, camX, camY, halfWidth, halfHeight))) {
                startBake(district, camX, camY, halfWidth, halfHeight);
            }
            return ready?.district === district ? ready : undefined;
        },
        clear() {
            cancelPending();
            if (ready) {
                ready.canvas.width = 0;
                ready = undefined;
            }
        },
    };
}
