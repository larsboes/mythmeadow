import { Zone } from "../../../domain/map";
import { worldRaster, type TerrainLayer } from "./scenery";
import { districts } from "../../../domain/valley-map";
import { sceneMeasure, traceScene } from "../../scene-performance";
import type { TerrainChunk } from "./gpu-terrain";
import { HEIGHT, OX, OY, projectWorld, TERRAIN_HEIGHT, TERRAIN_PAD, WIDTH, type Draw, type SceneState } from "./projection";
import { paintFarmTerrain, paintTrailTerrain } from "./terrain";

export type SceneChunk = TerrainChunk & { layers: Draw[] };
const width = WIDTH + TERRAIN_PAD * 2;
const cacheLimit = 12;
const origins = districts.map(({ origin: [x, z] }) => {
    const [px, py] = projectWorld(x, z);
    return { x: px - OX - TERRAIN_PAD, y: py - OY };
});

export function terrainOverlaps(district: number, cameraX: number, cameraY: number) {
    const origin = origins[district];
    return origin && origin.x <= cameraX + WIDTH / 2 && origin.x + width >= cameraX - WIDTH / 2 &&
        origin.y <= cameraY + HEIGHT / 2 && origin.y + TERRAIN_HEIGHT >= cameraY - HEIGHT / 2;
}

export function paintVisibleTerrain(ctx: CanvasRenderingContext2D, chunk: TerrainChunk,
    cameraX: number, cameraY: number, halfWidth: number, halfHeight: number) {
    const left = Math.max(0, Math.floor(cameraX - halfWidth - chunk.x) - 2);
    const top = Math.max(0, Math.floor(cameraY - halfHeight - chunk.y) - 2);
    const right = Math.min(chunk.canvas.width, Math.ceil(cameraX + halfWidth - chunk.x) + 2);
    const bottom = Math.min(chunk.canvas.height, Math.ceil(cameraY + halfHeight - chunk.y) + 2);
    if (right <= left || bottom <= top) return;
    ctx.drawImage(chunk.canvas, left, top, right - left, bottom - top,
        chunk.x + left, chunk.y + top, right - left, bottom - top);
}

export function createTerrainCache(state: SceneState) {
    const ready = new Map<number, SceneChunk>();
    let pending: ReturnType<typeof prepare> | undefined;
    let priorities: number[] = [];
    let scheduled = false;

    function prepare(district: number) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = TERRAIN_HEIGHT;
        const background = canvas.getContext("2d")!;
        background.translate(TERRAIN_PAD, 0);
        const layers: TerrainLayer[] = [];
        const paint = district === Zone.Farm ? paintFarmTerrain(state, background, layers) : paintTrailTerrain(state, background, layers);
        return { district, canvas, layers, paint };
    }

    function advance(job: ReturnType<typeof prepare>) {
        const { zone, localProjection } = state;
        state.zone = job.district;
        state.localProjection = true;
        try { return job.paint.next().done; }
        finally {
            state.zone = zone;
            state.localProjection = localProjection;
        }
    }

    function finish(job: ReturnType<typeof prepare>) {
        const { district, canvas, layers } = job;
        const [baseX, baseZ] = districts[district]!.origin;
        const { x, y } = origins[district]!;
        const worldLayer = (layer: TerrainLayer): Draw => {
            const position = {
                depth: layer.depth + baseX + baseZ,
                order: district * 2 + 1,
                anchor: projectWorld(baseX + layer.tile[0], baseZ + layer.tile[1]),
            };
            if ("sprite" in layer) return { ...position, ...worldRaster(state, layer, x + TERRAIN_PAD, y) };
            return {
                ...position,
                atlasCache: { key: layer, revision: layer.revision },
                paint: () => {
                    state.zone = district;
                    state.localProjection = true;
                    state.context.save();
                    state.context.translate(x + TERRAIN_PAD, y);
                    try { layer.paint(); }
                    finally {
                        state.context.restore();
                        state.localProjection = false;
                    }
                },
            };
        };
        const chunk: SceneChunk = { district, canvas, x, y, layers: layers.map(worldLayer) };
        ready.set(district, chunk);
        if (ready.size > cacheLimit) ready.delete(ready.keys().next().value!);
        return chunk;
    }

    function warm() {
        scheduled = false;
        const district = priorities.find((id) => !ready.has(id));
        if (district === undefined || document.hidden) return;
        if (pending?.district !== district) pending = prepare(district);
        const start = traceScene ? performance.now() : 0;
        const done = advance(pending);
        if (done) {
            finish(pending);
            pending = undefined;
        }
        if (traceScene) sceneMeasure("terrain-slice", start, { district, done });
        schedule();
    }

    function schedule() {
        if (scheduled || !priorities.some((id) => !ready.has(id))) return;
        scheduled = true;
        // One slice at a time. A required district can finish from the same partial canvas.
        if ("requestIdleCallback" in window) requestIdleCallback(warm);
        else setTimeout(warm, 16);
    }

    return {
        get(district: number) {
            const cached = ready.get(district);
            if (cached) {
                ready.delete(district);
                ready.set(district, cached);
                return cached;
            }
            const partial = pending?.district === district;
            const job = partial ? pending! : prepare(district);
            if (partial) pending = undefined;
            const start = traceScene ? performance.now() : 0;
            while (!advance(job)) { /* This district is already visible. */ }
            const chunk = finish(job);
            if (traceScene) sceneMeasure("terrain-demand", start, { district, partial });
            return chunk;
        },
        warmNext(districtsToWarm: number[]) {
            priorities = [...new Set(districtsToWarm)].filter((id) => origins[id]).slice(0, cacheLimit);
            schedule();
        },
    };
}
