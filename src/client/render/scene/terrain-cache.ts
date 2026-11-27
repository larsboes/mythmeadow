import { Zone } from "../../../domain/zone";
import { rasterBytes, terrainBudget, terrainEvictions } from "./terrain-residency";
import { paintGroundPass } from "./ground-pass";
import { worldRaster, type TerrainLayer } from "./scenery";
import { districts } from "../../../domain/valley-map";
import { sceneMeasure, traceScene } from "../../scene-performance";
import type { TerrainChunk } from "./gpu-terrain";
import { groundHeight, HEIGHT, OX, OY, projectWorld, TERRAIN_HEIGHT, TERRAIN_PAD, WIDTH, type Draw, type SceneState } from "./projection";
import type { TerrainBakeReply } from "./terrain-bake.worker";
import { addTerraceOccluders, paintTerraces } from "./terraces";
import { paintFarmScenery, paintTrailScenery } from "./terrain";

export type SceneChunk = TerrainChunk & { layers: Draw[]; pad: number };
const warmBudgetMs = 4;
// Include worker startup and module loading; a healthy first bake can exceed a frame budget.
const workerTimeoutMs = 1200;
const metrics = districts.map(({ origin: [x, z] }) => {
    const pad = TERRAIN_PAD, width = WIDTH + pad * 2, height = TERRAIN_HEIGHT;
    const [px, py] = projectWorld(x, z);
    return { x: px - OX - pad, y: py - OY, pad, width, height };
});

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
    let visible: number[] = [];
    let scheduled = false;
    let worker: Worker | undefined;
    let workerUnavailable = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" ||
        new URLSearchParams(globalThis.location?.search).get("terrainWorker") === "0";
    let workerJob: { district: number; started: number; timeout: number } | undefined;
    const workerFailed = new Set<number>();

    function disableWorker(outcome: "timeout" | "error" | "dispatch") {
        if (workerJob) {
            window.clearTimeout(workerJob.timeout);
            if (traceScene) sceneMeasure("terrain-worker", workerJob.started, { district: workerJob.district, outcome });
        }
        workerJob = undefined;
        workerUnavailable = true;
        worker?.terminate();
        worker = undefined;
        schedule();
    }

    function pumpWorker() {
        if (workerUnavailable || workerJob || prebakedGround.size) return;
        const target = [...visible, ...priorities].find((id) =>
            id !== visible[0] && !ready.has(id) && pending?.district !== id && !workerFailed.has(id));
        if (target === undefined) return;
        try {
            if (!worker) {
                worker = new Worker(new URL("./terrain-bake.worker.ts", import.meta.url), { type: "module" });
                worker.addEventListener("message", ({ data }: MessageEvent<TerrainBakeReply>) => {
                    const job = workerJob;
                    if (job) window.clearTimeout(job.timeout);
                    workerJob = undefined;
                    if (data.bitmap) {
                        if (ready.has(data.district) || pending?.district === data.district || !wanted(data.district)) data.bitmap.close();
                        else prebakedGround.set(data.district, data.bitmap);
                    } else {
                        workerFailed.add(data.district);
                    }
                    if (traceScene && job) sceneMeasure("terrain-worker", job.started, {
                        district: data.district, outcome: prebakedGround.has(data.district) ? "ready" : data.bitmap ? "discarded" : "failed",
                    });
                    recordResidency();
                    schedule();
                    pumpWorker();
                });
                worker.addEventListener("error", () => disableWorker("error"));
            }
            const timeout = window.setTimeout(() => disableWorker("timeout"), workerTimeoutMs);
            workerJob = { district: target, started: performance.now(), timeout };
            worker.postMessage(target);
        } catch {
            disableWorker("dispatch");
        }
    }

    function releaseGround(district: number) {
        prebakedGround.get(district)?.close();
        prebakedGround.delete(district);
    }

    function wanted(district: number) {
        return visible.includes(district) || priorities.includes(district);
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

    function trim(keep?: number) {
        const protectedDistricts = new Set([...visible, ...priorities, ...(keep === undefined ? [] : [keep])]);
        const entries = [...ready].map(([district, chunk]) => [district, rasterBytes(chunk.canvas)] as const);
        for (const district of terrainEvictions(entries, protectedDistricts, terrainBudget)) {
            ready.get(district)!.canvas.width = 0;
            ready.delete(district);
        }
    }

    function discardPending() {
        if (!pending) return;
        inDistrict(pending.district, () => pending?.paint.return());
        pending.canvas.width = 0;
        pending = undefined;
    }

    function updateTargets() {
        if (pending && !wanted(pending.district)) discardPending();
        for (const district of prebakedGround.keys()) if (!wanted(district)) releaseGround(district);
        trim();
        pumpWorker();
        schedule();
    }

    function prepare(district: number) {
        const m = metrics[district]!;
        const canvas = document.createElement("canvas");
        canvas.width = m.width;
        canvas.height = m.height;
        const background = canvas.getContext("2d")!;
        const bitmap = prebakedGround.get(district);
        const skipGround = Boolean(bitmap);
        if (bitmap) {
            background.drawImage(bitmap, 0, 0);
            releaseGround(district);
        }
        background.translate(m.pad, 0);
        const layers: TerrainLayer[] = [];
        const scenery = district === Zone.Farm ? paintFarmScenery : paintTrailScenery;
        function* paint(state: SceneState) {
            if (!skipGround) yield* paintGroundPass(state, background);
            yield* paintTerraces(state, background, layers, scenery);
        }
        return { district, canvas, layers, paint: paint(state), phase: "paint" as "paint" | "occlude" };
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
        inDistrict(job.district, () => addTerraceOccluders(state, job.canvas, job.layers));
        return true;
    }

    function finish(job: ReturnType<typeof prepare>) {
        const { district, canvas, layers } = job;
        // The worker can reply after prepare() has started painting the same district on the main thread.
        releaseGround(district);
        const [baseX, baseZ] = districts[district]!.origin;
        const { x, y, pad } = metrics[district]!;
        const worldLayer = (layer: TerrainLayer): Draw => {
            const position = {
                depth: layer.depth + baseX + baseZ,
                order: district * 2 + 1,
                anchor: projectWorld(baseX + layer.tile[0], baseZ + layer.tile[1], groundHeight(district, ...layer.tile)),
            };
            if ("sprite" in layer) return { ...position, ...worldRaster(state, layer, x + pad, y) };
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
        return visible.find((id) => !ready.has(id)) ?? priorities.find((id) => !ready.has(id));
    }

    function warm(deadline?: IdleDeadline | number) {
        scheduled = false;
        const start = performance.now();
        const isIdle = typeof deadline === "object" && typeof deadline.timeRemaining === "function";
        const budget = isIdle ? Math.max(0, Math.min(warmBudgetMs, deadline.timeRemaining() - 1.5)) : 3;
        if (budget === 0 && isIdle && !deadline.didTimeout) {
            schedule();
            return;
        }
        let district = nextTarget();
        if (district === undefined || document.hidden || district === workerJob?.district) return;
        let done = false;
        let finishedAny = false;
        while (district !== undefined) {
            if (pending?.district !== district) {
                discardPending();
                pending = prepare(district);
                recordResidency();
                pumpWorker();
            }
            done = Boolean(advance(pending));
            if (done) {
                const job = pending;
                pending = undefined;
                finish(job);
                finishedAny = true;
                district = nextTarget();
            }
            if (district === workerJob?.district || performance.now() - start >= budget) break;
        }
        if (finishedAny) state.invalidate();
        if (traceScene) sceneMeasure("terrain-slice", start, { district, done });
        schedule();
    }

    function schedule() {
        const next = nextTarget();
        if (scheduled || next === undefined || next === workerJob?.district) return;
        const hasUrgent = visible.includes(next);
        scheduled = true;
        // Urgent camera-overlapping chunks advance on RAF; background warming yields to idle time.
        if (hasUrgent) requestAnimationFrame(warm);
        else if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 90 });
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
            if (!partial) discardPending();
            pending = undefined;
            const start = traceScene ? performance.now() : 0;
            while (!advance(job)) { /* This district is already visible. */ }
            const chunk = finish(job);
            if (traceScene) sceneMeasure("terrain-demand", start, { district, partial });
            return chunk;
        },
        warmNext(districtsToWarm: number[]) {
            priorities = [...new Set(districtsToWarm)].filter((id) => metrics[id]);
            updateTargets();
        },
        keepVisible(districtsInView: number[]) {
            if (districtsInView.length === visible.length && districtsInView.every((id, i) => id === visible[i])) return;
            visible = districtsInView;
            updateTargets();
        },
    };
}
