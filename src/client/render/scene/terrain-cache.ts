import { Zone } from "../../../domain/map";
import { worldRaster, type TerrainLayer } from "./scenery";
import { districts } from "../../../domain/valley-map";
import { sceneMeasure, traceScene } from "../../scene-performance";
import type { TerrainChunk } from "./gpu-terrain";
import { districtCanvasSize, groundHeight, HEIGHT, OX, OY, projectWorld, WIDTH, type Draw, type SceneState } from "./projection";
import { districtRock } from "./district-themes";
import type { TerrainBakeReply } from "./terrain-bake.worker";
import { addTerraceOccluders, paintTerraces } from "./terraces";
import { paintFarmTerrain, paintTrailTerrain } from "./terrain";
import { drawingCanvas } from "../canvas";
import { rasterBytes, terrainEvictions } from "./terrain-residency";

export type SceneChunk = TerrainChunk & { layers: Draw[]; pad: number };
const warmBudgetMs = 4;
const metrics = districts.map(({ origin: [x, z], size }) => {
    const { pad, width, height } = districtCanvasSize(size);
    const [px, py] = projectWorld(x, z);
    return { x: px - OX - pad, y: py - OY, pad, width, height };
});
/**
 * Byte budget for finished terrain. It fits every district (about 80 MB of RGBA canvases, 1600×1000
 * to 2080×1235 px each), so a long walk never re-bakes one mid-frame: limiting the cache to 8
 * districts caused frame stalls (11 frame intervals over 34 ms on a six-district tour, versus 1 with
 * all 12). On an iPhone 14 Pro the full cache held 79.5 MiB and never re-baked at a crossing.
 * Change it only with a measurement on a target device (issue #6, slices 3 and 4). Visible and
 * upcoming districts are never evicted.
 */
const terrainBudget = metrics.reduce((sum, m) => sum + rasterBytes(m), 0);

export function terrainOverlaps(
    district: number,
    cameraX: number,
    cameraY: number,
    halfWidth = WIDTH / 2,
    halfHeight = HEIGHT / 2,
) {
    const m = metrics[district];
    return m && m.x <= cameraX + halfWidth && m.x + m.width >= cameraX - halfWidth &&
        m.y <= cameraY + halfHeight && m.y + m.height >= cameraY - halfHeight;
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
    const prebakedGround = new Map<number, ImageBitmap>();
    let pending: ReturnType<typeof prepare> | undefined;
    let priorities: number[] = [];
    let urgent: number[] = [];
    let scheduled = false;
    let worker: Worker | undefined;
    // Opt-in until the worker returns one bitmap per terrace level. Its single bitmap already holds
    // every cliff face, so the main thread then paints lower-level scenery over higher cliffs
    // (TODO.md, "Worker terrain per terrace level"). `?terrainWorker=1` turns it on for that work.
    let workerUnavailable = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" ||
        new URLSearchParams(globalThis.location?.search).get("terrainWorker") !== "1";
    let workerBusy = false;
    const workerFailed = new Set<number>();

    function pumpWorker() {
        if (workerUnavailable || workerBusy) return;
        // Hold at most one transferred bitmap, so worker output cannot pile up ahead of the main thread.
        if (prebakedGround.size) return;
        const target = [...urgent, ...priorities].find((id) =>
            !ready.has(id) && pending?.district !== id && !workerFailed.has(id));
        if (target === undefined) return;
        try {
            if (!worker) {
                worker = new Worker(new URL("./terrain-bake.worker.ts", import.meta.url), { type: "module" });
                worker.addEventListener("message", ({ data }: MessageEvent<TerrainBakeReply>) => {
                    workerBusy = false;
                    if (data.bitmap) {
                        if (ready.has(data.district) || pending?.district === data.district || !wanted(data.district)) data.bitmap.close();
                        else prebakedGround.set(data.district, data.bitmap);
                    } else {
                        workerFailed.add(data.district);
                    }
                    recordResidency();
                    schedule();
                    pumpWorker();
                });
                worker.addEventListener("error", () => {
                    workerUnavailable = true;
                    workerBusy = false;
                });
            }
            workerBusy = true;
            worker.postMessage({ district: target });
        } catch {
            workerUnavailable = true;
            workerBusy = false;
        }
    }

    function releaseGround(district: number) {
        prebakedGround.get(district)?.close();
        prebakedGround.delete(district);
    }

    function wanted(district: number) {
        return urgent.includes(district) || priorities.includes(district);
    }

    /** Drop least recently used districts over budget. Zeroing the canvas frees its pixels at once. */
    function trim(keep: number) {
        const protectedDistricts = new Set([...urgent, ...priorities, state.zone, keep]);
        const entries = [...ready].map(([district, chunk]) => [district, rasterBytes(chunk.canvas)] as const);
        for (const district of terrainEvictions(entries, protectedDistricts, terrainBudget)) {
            ready.get(district)!.canvas.width = 0;
            ready.delete(district);
        }
    }

    function recordResidency() {
        if (!traceScene) return;
        // Nominal storage by owner; excludes worker surfaces still in flight, sprites, and GPU textures.
        const rgbaBytes = [...ready.values()].reduce((sum, { canvas }) => sum + rasterBytes(canvas), 0);
        const bitmapBytes = [...prebakedGround.values()].reduce((sum, bitmap) => sum + rasterBytes(bitmap), 0);
        sceneMeasure("terrain-residency", performance.now(), {
            districts: ready.size, rgbaBytes, bitmapBytes, pendingBytes: pending ? rasterBytes(pending.canvas) : 0,
        });
    }

    /** New warm targets: release worker bitmaps nobody wants any more, then keep baking. */
    function updateTargets() {
        for (const district of [...prebakedGround.keys()]) if (!wanted(district)) releaseGround(district);
        pumpWorker();
        schedule();
    }

    function prepare(district: number) {
        const m = metrics[district]!;
        const { canvas, context: background } = drawingCanvas(m.width, m.height);
        const bitmap = prebakedGround.get(district);
        const skipGround = Boolean(bitmap);
        if (bitmap) {
            background.drawImage(bitmap, 0, 0);
            releaseGround(district);
        }
        background.translate(m.pad, 0);
        const layers: TerrainLayer[] = [];
        const basePainter = district === Zone.Farm ? paintFarmTerrain : paintTrailTerrain;
        const painter = (s: SceneState, ctx: CanvasRenderingContext2D, l: TerrainLayer[]) => basePainter(s, ctx, l, skipGround);
        const paint = paintTerraces(state, background, layers, painter, districtRock(district), skipGround);
        return { district, canvas, pad: m.pad, layers, paint, phase: "paint" as "paint" | "occlude" };
    }

    /** Paint one slice in district-local projection, then restore the live frame's projection. */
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

    function advance(job: ReturnType<typeof prepare>) {
        if (job.phase === "paint") {
            const done = inDistrict(job.district, () => job.paint.next().done);
            if (done) job.phase = "occlude";
            return false;
        }
        inDistrict(job.district, () => addTerraceOccluders(state, job.canvas, job.layers, job.pad));
        return true;
    }

    function finish(job: ReturnType<typeof prepare>) {
        const { district, canvas, pad, layers } = job;
        // The worker can reply after prepare() has started painting the same district on the main thread.
        releaseGround(district);
        const [baseX, baseZ] = districts[district]!.origin;
        const { x, y } = metrics[district]!;
        const worldLayer = (layer: TerrainLayer): Draw => {
            const position = {
                depth: layer.depth + baseX + baseZ,
                order: 1,
                anchor: projectWorld(baseX + layer.tile[0], baseZ + layer.tile[1], groundHeight(district, ...layer.tile)),
            };
            if ("sprite" in layer) {
                const treeKey = layer.treeId !== undefined ? (district << 12) | layer.treeId : undefined;
                return { ...position, treeKey, ...worldRaster(state, layer, x + pad, y) };
            }
            return {
                ...position,
                atlasCache: { key: layer, revision: layer.revision },
                paint: () => {
                    state.zone = district;
                    state.localProjection = true;
                    state.groundLift = groundHeight(district, ...layer.tile);
                    state.context.save();
                    state.context.translate(x + pad, y);
                    try { layer.paint(); }
                    finally {
                        state.context.restore();
                        state.localProjection = false;
                        state.groundLift = undefined;
                    }
                },
            };
        };
        const chunk: SceneChunk = { district, canvas, x, y, pad, layers: layers.map(worldLayer) };
        ready.set(district, chunk);
        trim(district);
        recordResidency();
        pumpWorker();
        return chunk;
    }

    function nextTarget() {
        return urgent.find((id) => !ready.has(id)) ?? priorities.find((id) => !ready.has(id));
    }

    function warm(deadline?: IdleDeadline | number) {
        scheduled = false;
        const start = performance.now();
        const isIdle = typeof deadline === "object" && typeof deadline.timeRemaining === "function";
        const budget = isIdle ? Math.max(warmBudgetMs, Math.min(12, deadline.timeRemaining() - 1.5)) : 3;
        let district = nextTarget();
        if (district === undefined || document.hidden) return;
        let done = false;
        let finishedAny = false;
        while (district !== undefined) {
            if (pending?.district !== district) pending = prepare(district);
            done = Boolean(advance(pending));
            if (done) {
                finish(pending);
                pending = undefined;
                finishedAny = true;
                district = nextTarget();
            }
            if (performance.now() - start >= budget) break;
        }
        if (finishedAny) state.invalidate();
        if (traceScene) sceneMeasure("terrain-slice", start, { district, done });
        schedule();
    }

    function schedule() {
        const hasUrgent = urgent.some((id) => !ready.has(id));
        if (scheduled || (!hasUrgent && !priorities.some((id) => !ready.has(id)))) return;
        scheduled = true;
        // Urgent camera-overlapping chunks advance on RAF; background warming yields to idle time.
        if (hasUrgent) requestAnimationFrame(warm);
        else if ("requestIdleCallback" in window) requestIdleCallback(warm);
        else setTimeout(warm, 16);
    }

    return {
        getIfReady(district: number) {
            const cached = ready.get(district);
            if (!cached) return undefined;
            ready.delete(district);
            ready.set(district, cached);
            return cached;
        },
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
            priorities = [...new Set(districtsToWarm)].filter((id) => metrics[id] && !ready.has(id));
            updateTargets();
        },
        warmUrgent(districtsToWarm: number[]) {
            urgent = [...new Set(districtsToWarm)].filter((id) => metrics[id] && !ready.has(id));
            updateTargets();
        },
        cachedChunk(district: number) {
            return ready.get(district);
        },
    };
}
