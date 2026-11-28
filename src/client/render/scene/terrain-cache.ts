import { Zone } from "../../../domain/map";
import { worldRaster, type TerrainLayer } from "./scenery";
import { districts } from "../../../domain/valley-map";
import { sceneMeasure, traceScene } from "../../scene-performance";
import type { TerrainChunk } from "./gpu-terrain";
import { districtCanvasSize, groundHeight, HEIGHT, OX, OY, projectWorld, WIDTH, type Draw, type SceneState } from "./projection";
import { districtRock } from "./district-themes";
import type { TerraceBitmaps, TerrainBakeJob, TerrainBakeReply } from "./terrain-bake.worker";
import { addTerraceOccluders, paintTerraces } from "./terraces";
import { paintFarmScenery, paintTrailScenery } from "./terrain";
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

function* bitmaps(levels: ReadonlyMap<number, TerraceBitmaps>) {
    for (const { ground, overlay } of levels.values()) {
        yield ground;
        if (overlay) yield overlay;
    }
}

export function createTerrainCache(state: SceneState) {
    const ready = new Map<number, SceneChunk>();
    const prebakedGround = new Map<number, Map<number, TerraceBitmaps>>();
    let pending: ReturnType<typeof prepare> | undefined;
    let priorities: number[] = [];
    let urgent: number[] = [];
    let scheduled = false;
    let worker: Worker | undefined;
    const workerMode = new URLSearchParams(globalThis.location?.search).get("terrainWorker");
    // Screenshot comparisons require proof of worker use rather than silently falling back.
    const waitForWorker = workerMode === "wait";
    // Chromium's OffscreenCanvas uses hard clip edges, unlike the regular canvas fallback.
    let workerUnavailable = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" ||
        (!waitForWorker && workerMode !== "1");
    let workerBusy = false;
    const workerFailed = new Set<number>();

    function pumpWorker() {
        if (workerUnavailable || workerBusy) return;
        // Hold at most one district's transferred bitmaps, including while its scenery is in progress.
        if (prebakedGround.size) return;
        const target = [...urgent, ...priorities].find((id) =>
            !ready.has(id) && pending?.district !== id && !workerFailed.has(id));
        if (target === undefined) return;
        try {
            if (!worker) {
                worker = new Worker(new URL("./terrain-bake.worker.ts", import.meta.url), { type: "module" });
                worker.addEventListener("message", ({ data }: MessageEvent<TerrainBakeReply>) => {
                    workerBusy = false;
                    if (data.levels) {
                        if (ready.has(data.district) || pending?.district === data.district || !wanted(data.district)) {
                            for (const bitmap of bitmaps(data.levels)) bitmap.close();
                        } else prebakedGround.set(data.district, data.levels);
                    } else {
                        workerFailed.add(data.district);
                    }
                    recordResidency();
                    schedule();
                    pumpWorker();
                });
                worker.addEventListener("error", disableWorker);
            }
            workerBusy = true;
            worker.postMessage({ district: target } satisfies TerrainBakeJob);
        } catch {
            disableWorker();
        }
    }

    function disableWorker() {
        worker?.terminate();
        worker = undefined;
        workerUnavailable = true;
        workerBusy = false;
    }

    function releaseGround(district: number) {
        const levels = prebakedGround.get(district);
        if (!levels) return;
        for (const bitmap of bitmaps(levels)) bitmap.close();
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

    function recordResidency(demandCanvas?: HTMLCanvasElement) {
        if (!traceScene) return;
        // Nominal storage by owner; excludes worker surfaces still in flight, sprites, and GPU textures.
        const rgbaBytes = [...ready.values()].reduce((sum, { canvas }) => sum + rasterBytes(canvas), 0);
        let bitmapBytes = 0;
        for (const levels of prebakedGround.values()) for (const bitmap of bitmaps(levels)) bitmapBytes += rasterBytes(bitmap);
        const pendingBytes = (pending ? rasterBytes(pending.canvas) : 0) + (demandCanvas ? rasterBytes(demandCanvas) : 0);
        sceneMeasure("terrain-residency", performance.now(), { districts: ready.size, rgbaBytes, bitmapBytes, pendingBytes });
    }

    /** New warm targets: release worker bitmaps nobody wants any more, then keep baking. */
    function updateTargets() {
        if (pending && !wanted(pending.district)) discardPending();
        for (const district of prebakedGround.keys()) if (!wanted(district)) releaseGround(district);
        pumpWorker();
        schedule();
    }

    function prepare(district: number) {
        const m = metrics[district]!;
        const { canvas, context: background } = drawingCanvas(m.width, m.height);
        background.translate(m.pad, 0);
        const layers: TerrainLayer[] = [];
        const scenery = district === Zone.Farm ? paintFarmScenery : paintTrailScenery;
        const paint = paintTerraces(state, background, layers, scenery, districtRock(district), m.pad, prebakedGround.get(district));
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

    function discardPending() {
        if (!pending) return;
        const { district, paint, canvas } = pending;
        inDistrict(district, () => paint.return(undefined));
        canvas.width = 0;
        pending = undefined;
        releaseGround(district);
    }

    function advance(job: ReturnType<typeof prepare>) {
        if (job.phase === "paint") {
            const done = inDistrict(job.district, () => job.paint.next().done);
            if (done) {
                releaseGround(job.district);
                job.phase = "occlude";
            }
            return false;
        }
        inDistrict(job.district, () => addTerraceOccluders(state, job.canvas, job.layers, job.pad));
        return true;
    }

    function finish(job: ReturnType<typeof prepare>) {
        const { district, canvas, pad, layers } = job;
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
        if (waitForWorker) performance.mark("fablefurrow:terrain-worker-ready", { detail: district });
        trim(district);
        recordResidency();
        pumpWorker();
        return chunk;
    }

    function waitingForGround(district: number) {
        return waitForWorker && pending?.district !== district && !prebakedGround.has(district);
    }

    function nextTarget() {
        const canBake = (id: number) => !ready.has(id) && !waitingForGround(id);
        return urgent.find(canBake) ?? priorities.find(canBake);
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
            if (pending?.district !== district) {
                discardPending();
                pending = prepare(district);
                recordResidency();
                pumpWorker();
            }
            done = advance(pending);
            if (done) {
                const job = pending;
                pending = undefined;
                finish(job);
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
        if (scheduled) return;
        const target = nextTarget();
        if (target === undefined) return;
        scheduled = true;
        // Urgent camera-overlapping chunks advance on RAF; background warming yields to idle time.
        if (urgent.includes(target)) requestAnimationFrame(warm);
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
            if (waitingForGround(district)) return undefined;
            const partial = pending?.district === district;
            const job = partial ? pending! : prepare(district);
            if (!partial) recordResidency(job.canvas);
            const start = traceScene ? performance.now() : 0;
            while (!advance(job)) { /* This district is already visible. */ }
            if (partial) pending = undefined;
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
