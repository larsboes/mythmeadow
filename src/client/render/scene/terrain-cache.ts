import { sceneMeasure, terrainWorkerReadyMark, traceScene } from "../../scene-performance";
import { avatarStrideActive } from "./avatar-motion";
import { cameraAvatar, HEIGHT, WIDTH, type SceneState } from "./projection";
import { prepareTerrain, terrainMetrics, type TerrainTier } from "./terrain-bake";
import type { TerraceBitmaps, TerrainBakeJob, TerrainBakeReply } from "./terrain-bake.worker";
import type { SceneChunk } from "./terrain-chunk";
import { nextMainTarget, nextReducedTarget, rasterBytes, reducedTerrainBudget, terrainBudget } from "./terrain-residency";

const sliceBudgetMs = 3;
const reducedSliceBudgetMs = sliceBudgetMs / 2;
const idleReserveMs = 1.5;
const workerMode = new URLSearchParams(globalThis.location?.search).get("terrainWorker");

/** Broad-phase raster bounds, including room for scenery outside the tile diamond. */
export function terrainOverlaps(district: number, cameraX: number, cameraY: number, halfWidth = WIDTH / 2, halfHeight = HEIGHT / 2) {
    const m = terrainMetrics[district];
    return m && m.x <= cameraX + halfWidth && m.x + m.width >= cameraX - halfWidth &&
        m.y <= cameraY + halfHeight && m.y + m.height >= cameraY - halfHeight;
}

function* bitmaps(levels: ReadonlyMap<number, TerraceBitmaps>) {
    for (const { ground, overlay } of levels.values()) {
        yield ground.bitmap;
        if (overlay) yield overlay.bitmap;
    }
}

/** Own the permanent reduced bakes and the current camera/heading's full bakes. */
export function createTerrainCache(state: SceneState) {
    const full = new Map<number, SceneChunk>();
    const reduced = new Map<number, SceneChunk>();
    // Pair full-resolution cliff cuts with the permanent base raster. Only the GPU
    // path uses this pair, and only while it can supply the full ground texture.
    const uploaded = new Map<number, SceneChunk>();
    const pending: Partial<Record<TerrainTier, ReturnType<typeof prepareTerrain>>> = {};
    const prebakedGround = new Map<number, Map<number, TerraceBitmaps>>();
    type Target = { district: number; tier: TerrainTier; urgent: boolean };
    let entryDistrict: number | undefined;
    let visible: number[] = [];
    let wanted = new Set<number>();
    let scheduled: { urgent: boolean; cancel: () => void } | undefined;
    let worker: Worker | undefined;
    // Screenshot comparisons require proof of worker use rather than silently falling back.
    const waitForWorker = workerMode === "wait";
    let workerUnavailable = typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" ||
        (!waitForWorker && workerMode !== "1");
    let workerTarget: number | undefined;
    const workerFailed = new Set<number>();
    let reducedFrames = 0;
    let maxReducedRun = 0;
    let maxActiveReducedRun = 0;
    let activeReducedRun = 0;
    let previousActive: number | undefined;
    let visibleDowngrades = 0;
    let missingActiveFrames = 0;
    let previousFull = new Set<number>();
    let reducedRuns = new Map<number, number>();

    function pumpWorker() {
        // Hold at most one district's transferred bitmaps, including while its scenery is in progress.
        if (workerUnavailable || workerTarget !== undefined || prebakedGround.size) return;
        // In live play, let the page handle the active district. Send the next
        // approach to the worker while the player is still walking toward it.
        const target = [...wanted].find(id => (waitForWorker || id !== state.zone) &&
            !full.has(id) && pending.full?.district !== id && !workerFailed.has(id));
        if (target === undefined) return;
        try {
            if (!worker) {
                worker = new Worker(new URL("./terrain-bake.worker.ts", import.meta.url), { type: "module" });
                worker.addEventListener("message", ({ data }: MessageEvent<TerrainBakeReply>) => {
                    workerTarget = undefined;
                    if (data.levels) {
                        if (wanted.has(data.district) && !full.has(data.district) && pending.full?.district !== data.district) {
                            prebakedGround.set(data.district, data.levels);
                        } else for (const bitmap of bitmaps(data.levels)) bitmap.close();
                    } else workerFailed.add(data.district);
                    recordResidency();
                    pumpWorker();
                    schedule();
                });
                worker.addEventListener("error", disableWorker);
            }
            workerTarget = target;
            worker.postMessage({ district: target } satisfies TerrainBakeJob);
        } catch {
            disableWorker();
        }
    }

    function disableWorker() {
        worker?.terminate();
        worker = undefined;
        workerUnavailable = true;
        workerTarget = undefined;
        schedule();
    }

    function releaseGround(district: number) {
        const levels = prebakedGround.get(district);
        if (!levels) return;
        for (const bitmap of bitmaps(levels)) bitmap.close();
        prebakedGround.delete(district);
    }

    function recordResidency() {
        if (!traceScene) return;
        // Nominal district rasters only; excludes worker surfaces in flight, sprites, and GPU textures.
        const bytes = (chunks: ReadonlyMap<number, SceneChunk>) => [...chunks.values()]
            .reduce((sum, { canvas }) => sum + rasterBytes(canvas), 0);
        let bitmapBytes = 0;
        for (const levels of prebakedGround.values()) for (const bitmap of bitmaps(levels)) bitmapBytes += rasterBytes(bitmap);
        const pendingBytes = Object.values(pending).reduce((sum, { canvas }) => sum + rasterBytes(canvas), 0);
        sceneMeasure("terrain-residency", performance.now(), {
            cutBytes: [...full.values(), ...uploaded.values()].reduce((sum, chunk) => sum + (chunk.cutBytes ?? 0), 0),
            districts: full.size, rgbaBytes: bytes(full), reducedDistricts: reduced.size, reducedBytes: bytes(reduced),
            terrainBudget: terrainBudget(wanted), reducedTerrainBudget, bitmapBytes, pendingBytes,
            reducedFrames, maxReducedRun, maxActiveReducedRun, visibleDowngrades, missingActiveFrames,
        });
    }

    function discardFull() {
        if (!pending.full) return;
        const { district } = pending.full;
        pending.full.discard();
        delete pending.full;
        releaseGround(district);
    }

    const waitingForGround = (district: number) =>
        waitForWorker && pending.full?.district !== district && !prebakedGround.has(district);

    function nextTarget(): Target | undefined {
        const missingVisible = entryDistrict ?? visible.find((id) => !reduced.has(id));
        if (missingVisible !== undefined) return { district: missingVisible, tier: "reduced", urgent: true };
        // Only the active district needs an animation-frame promotion. Neighbors
        // already have ground and sorted scenery, so promote them in idle time.
        const priorities = [...wanted];
        const visibleFull = priorities.filter(id => visible.includes(id));
        const activeWorker = !waitForWorker && workerTarget === state.zone ? undefined : workerTarget;
        const urgent = nextMainTarget(visibleFull, [], full, activeWorker, waitingForGround);
        // Never restart a bake just because another wanted district moved ahead of it.
        if (pending.full) return { district: pending.full.district, tier: "full", urgent: urgent === state.zone };
        if (urgent !== undefined) return { district: urgent, tier: "full", urgent: urgent === state.zone };
        const local = cameraAvatar(state);
        const moving = !!local && !state.motion.matches && avatarStrideActive(local, state.paintedAt);
        const background = nextReducedTarget(priorities, reduced, pending.reduced?.district, moving);
        if (background !== undefined) return { district: background, tier: "reduced", urgent: false };
        const ahead = nextMainTarget([], priorities, full, activeWorker, waitingForGround);
        return ahead === undefined ? undefined : { district: ahead, tier: "full", urgent: false };
    }

    function warm(deadline?: IdleDeadline) {
        scheduled = undefined;
        if (document.hidden) return;
        const start = performance.now();
        let target = nextTarget();
        if (!target) return;
        const first = target;
        const limit = first.tier === "reduced" ? reducedSliceBudgetMs : sliceBudgetMs;
        const budget = deadline && !deadline.didTimeout ? Math.max(0, Math.min(limit, deadline.timeRemaining() - idleReserveMs)) : limit;
        let last: Target | undefined;
        let finishedAny = false;
        while (target && performance.now() - start < budget) {
            last = target;
            const { district, tier } = target;
            let job = pending[tier];
            if (job?.district !== district) {
                // A cold camera or confirmed spawn can preempt an unfinished reduced bake.
                job?.discard();
                job = pending[tier] = prepareTerrain(state, district, tier, tier === "full" ? prebakedGround.get(district) : undefined);
                recordResidency();
                pumpWorker();
            }
            const chunk = job.advance(() => releaseGround(district));
            if (!chunk) continue;
            delete pending[tier];
            (tier === "full" ? full : reduced).set(district, chunk);
            if (tier === "reduced" && district === entryDistrict) entryDistrict = undefined;
            if (job.fromWorker && (waitForWorker || traceScene)) performance.mark(terrainWorkerReadyMark, { detail: district });
            recordResidency();
            pumpWorker();
            finishedAny = true;
            target = nextTarget();
            // Don't mix tier budgets or let background work extend a visible slice.
            if (target?.tier !== first.tier || target.urgent !== first.urgent) break;
        }
        if (finishedAny) state.invalidate();
        if (traceScene && budget > 0) sceneMeasure("terrain-slice", start, { first, last, done: finishedAny });
        schedule();
    }

    function schedule() {
        const urgent = document.hidden ? undefined : nextTarget()?.urgent;
        if (scheduled?.urgent === urgent) return;
        scheduled?.cancel();
        scheduled = undefined;
        if (urgent === undefined) return;
        if (urgent) {
            const id = requestAnimationFrame(() => warm());
            scheduled = { urgent: true, cancel: () => cancelAnimationFrame(id) };
        } else if ("requestIdleCallback" in window) {
            const id = requestIdleCallback(warm, { timeout: 250 });
            scheduled = { urgent: false, cancel: () => cancelIdleCallback(id) };
        } else {
            const id = setTimeout(warm, 16);
            scheduled = { urgent: false, cancel: () => clearTimeout(id) };
        }
    }

    document.addEventListener("visibilitychange", schedule);
    return {
        /** Prioritize the room-confirmed entry district over the preview and any background bakes. */
        prepareEntry(district: number | undefined) {
            const missing = district !== undefined && !reduced.has(district) ? district : undefined;
            if (entryDistrict !== missing) {
                entryDistrict = missing;
                schedule();
            }
            return missing === undefined;
        },
        /** Camera order starts with the active district. Full targets include directional exits. */
        updateTargets(camera: number[], fullTargets: Set<number>, hasTexture?: (district: number) => boolean) {
            for (const id of uploaded.keys()) if (!hasTexture?.(id)) uploaded.delete(id);
            if (hasTexture) for (const id of fullTargets) {
                if (uploaded.has(id) || (full.has(id) && reduced.has(id) && hasTexture(id))) fullTargets.delete(id);
            }
            const order = [...fullTargets];
            const changed = camera.length !== visible.length || camera.some((id, i) => id !== visible[i]) ||
                fullTargets.size !== wanted.size || [...wanted].some((id, i) => order[i] !== id);
            if (changed) {
                visible = camera;
                wanted = fullTargets;
                if (pending.full && !wanted.has(pending.full.district)) discardFull();
                for (const district of prebakedGround.keys()) if (!wanted.has(district)) releaseGround(district);
                for (const [district, chunk] of full) {
                    if (wanted.has(district)) continue;
                    const base = reduced.get(district);
                    if (base && hasTexture?.(district)) {
                        uploaded.set(district, { ...base, layers: chunk.layers, cutBytes: chunk.cutBytes });
                    }
                    chunk.canvas.width = 0;
                    full.delete(district);
                }
                recordResidency();
                pumpWorker();
            }
            schedule();
        },
        /** A cache miss never starts synchronous paint. */
        get(district: number) {
            return full.get(district) ?? uploaded.get(district) ?? reduced.get(district);
        },
        fullChunk(district: number) {
            return full.get(district);
        },
        /** The permanent reduced raster. GPU mode measures its ink to crop both tiers' textures. */
        reducedChunk(district: number) {
            return reduced.get(district);
        },
        /** Count frames that actually composited reduced pixels, not requests for them. */
        recordFrame(painted: readonly SceneChunk[], fullTexture?: (id: number) => boolean) {
            if (!traceScene) return false;
            const nextFull = new Set<number>();
            const nextRuns = new Map<number, number>();
            const active = painted.find(({ district }) => district === state.zone);
            for (const { district, scale } of painted) {
                if (scale === 1 || fullTexture?.(district)) {
                    nextFull.add(district);
                    continue;
                }
                if (previousFull.has(district)) visibleDowngrades++;
                const run = (reducedRuns.get(district) ?? 0) + 1;
                nextRuns.set(district, run);
                maxReducedRun = Math.max(maxReducedRun, run);
            }
            previousFull = nextFull;
            reducedRuns = nextRuns;
            if (state.ownSlot !== undefined && active && !nextFull.has(active.district)) {
                activeReducedRun = previousActive === state.zone ? activeReducedRun + 1 : 1;
                maxActiveReducedRun = Math.max(maxActiveReducedRun, activeReducedRun);
            } else activeReducedRun = 0;
            previousActive = state.zone;
            const missing = state.ownSlot !== undefined && !active;
            if (missing) missingActiveFrames++;
            const drewReduced = nextRuns.size > 0;
            if (drewReduced) reducedFrames++;
            if (missing || drewReduced) recordResidency();
            return drewReduced;
        },
    };
}
