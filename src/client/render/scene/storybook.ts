import { CROP_TILE, type Tile, Zone } from "../../../domain/map";
import { IONA, Stage } from "../../../domain/story";
import { districts } from "../../../domain/valley-map";
import { terrainPaintedMark } from "../../scene-performance";
import { paintDistrictActors } from "./actors";
import { deckAvatarDepth, paintRopeBridges } from "./rope-bridge";
import { localAvatarSize, paintAvatar } from "./avatar-actor";
import { paintValleyBackdrop } from "./backdrop";
import type { StorybookView } from "./camera";
import { createForegroundStaging } from "./foreground";
import { createGpuTerrain, type TerrainMode } from "./gpu-terrain";
import { ionaStageOffsetX } from "./npc-actor";
import { paintFloatingPopups } from "./popups";
import { avatarLift, avatarPosition, avatarStrideActive } from "./avatar-motion";
import {
    atGround, displayAvatar, ellipse, groundHeight, HEIGHT, projectWorld, tileCenter, TOOL_ANIMATION_MS, WIDTH,
    type DistrictDraw, type Draw, type Point, type SceneState,
} from "./projection";
import { paintDistrictLighting } from "./lighting";
import { paintDistrictSigns } from "./props";
import { createTerrainCache, terrainOverlaps } from "./terrain-cache";
import { paintVisibleTerrain, type SceneChunk } from "./terrain-chunk";
import { createCoverageQueue } from "./terrain-coverage";
import { createTerrainDetail, detailZoomThreshold } from "./terrain-detail";
import { fullTierDistricts, groundInView, type TerrainApproach } from "./terrain-residency";
import { createVisibleLayers, layerPadX, layerPadY, mergeVisibleLayers } from "./visible-layers";
import { districtsForCamera } from "./world-chunk-grid";

const query = new URLSearchParams(globalThis.location?.search);
const shotDetail = query.get("terrainDetail");
/** `?renderer=canvas` keeps the Canvas 2D path, for comparisons and devices that lack the memory for WebGL. */
const startOnGpu = query.get("renderer") !== "canvas";

// Isometric depth is world x + z. Each center adds half the side on both axes.
const districtDepth = districts.map(({ origin: [x, z], size }) => x + z + size);

/** Paint the storybook world; Canvas and optional WebGL use the same ordering and camera. */
export function createStorybookRenderer(
    state: SceneState,
    gpuCanvas: HTMLCanvasElement,
    reportTerrain: (mode: TerrainMode) => void,
    reportSprites: (active: boolean) => void,
) {
    const { context, motion, invalidate } = state;
    const terrain = createTerrainCache(state);
    const terrainDetail = createTerrainDetail(state);
    const selectLayers = createVisibleLayers();
    const scanCoverage = createCoverageQueue();
    let stageForeground: ReturnType<typeof createForegroundStaging> | undefined;
    let spritesOnGpu = false;
    const markKeys = new Map<string, object>();
    let gpu: ReturnType<typeof createGpuTerrain> | undefined;
    let lastShotTier = "";
    let drewReduced = false;
    let clippedTerrainTexels = 0;

    function recordPaintedTerrain(painted: readonly SceneChunk[]) {
        drewReduced = terrain.recordFrame(painted, gpu?.hasFull);
        if (shotDetail !== "inspect" && shotDetail !== "reduced") return;
        const active = painted.find(({ district }) => district === state.zone);
        const reduced = active && active.scale < 1 && !gpu?.hasFull(active.district);
        const key = `${state.zone}:${reduced}`;
        if (key === lastShotTier) return;
        lastShotTier = key;
        performance.clearMarks(terrainPaintedMark);
        if (!active) return;
        performance.mark(terrainPaintedMark, { detail: {
            district: active.district, reduced,
            treeLayers: active.layers.filter(({ treeKey }) => treeKey !== undefined).length,
        } });
    }

    function setGpuSprites(active: boolean) {
        spritesOnGpu = active;
        if (!active) {
            gpu?.clearForeground();
            stageForeground = undefined;
            markKeys.clear();
        }
        reportSprites(active);
    }

    function gpuFallback() {
        setGpuSprites(false);
        gpu?.dispose();
        gpu = undefined;
        gpuCanvas.hidden = true;
        invalidate();
        state.paintedAt = -Infinity;
        reportTerrain("unavailable");
    }

    function toggleGpuTerrain() {
        if (gpu) {
            setGpuSprites(false);
            gpu.dispose();
            gpu = undefined;
            gpuCanvas.hidden = true;
            reportTerrain("canvas");
        } else {
            try {
                gpu = createGpuTerrain(gpuCanvas);
                reportTerrain("gpu");
            } catch {
                gpuFallback();
            }
        }
        invalidate();
    }

    function toggleGpuSprites() {
        if (!gpu) return;
        setGpuSprites(!spritesOnGpu);
        state.paintedAt = -Infinity;
        invalidate();
    }

    gpuCanvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        gpuFallback();
    });
    gpuCanvas.addEventListener("webglcontextrestored", () => reportTerrain("canvas"));

    // WebGL draws terrain and sprites in a few calls. Canvas 2D needs one call per sprite, and Safari
    // pays a fixed cost for each. Without WebGL 2, the toggle falls back to Canvas.
    // Start without `invalidate`: the mount is still constructing this renderer, and the first frame draws anyway.
    if (startOnGpu) {
        try {
            gpu = createGpuTerrain(gpuCanvas);
            reportTerrain("gpu");
            setGpuSprites(true);
        } catch {
            gpu = undefined;
            reportTerrain("unavailable");
        }
    }

    function measuredInk(district: number) {
        const chunk = terrain.reducedChunk(district);
        return chunk?.coverage && { spans: chunk.coverage, scale: chunk.scale };
    }

    function draw(now: number, view: StorybookView, nearby: readonly number[], paintParticles: boolean, approach?: TerrainApproach) {
        const { x: camX, y: camY, zoom, halfWidth, halfHeight } = view;
        const visible = ([x, y]: Point, horizontal: number, vertical: number) =>
            Math.abs(x - camX) <= halfWidth + horizontal && Math.abs(y - camY) <= halfHeight + vertical;
        // Warm the active district first, then composite back-to-front in isometric depth order.
        const camera = [...new Set([state.zone, ...districtsForCamera(camX, camY, halfWidth, halfHeight), ...nearby])]
            .filter((id) => terrainOverlaps(id, camX, camY, halfWidth, halfHeight));
        // Keep overhanging trees and actors in the wider scenery pass.
        const ground = camera.filter(id => id === state.zone || groundInView(id, camX, camY, halfWidth, halfHeight));
        const fullTargets = fullTierDistricts(ground, approach?.avatar, approach?.crossings);
        if (shotDetail === "reduced") {
            fullTargets.delete(state.zone);
            gpu?.discardFull(state.zone);
        }
        terrain.updateTargets(camera, fullTargets, gpu?.hasFull);
        const chunks = [...camera]
            .sort((a, b) => districtDepth[a]! - districtDepth[b]! || a - b)
            .flatMap((id) => terrain.get(id) ?? []);
        const groundChunks = chunks.filter(({ district }) => ground.includes(district));
        const detail = terrainDetail.get(state.zone, camX, camY, zoom, halfWidth, halfHeight);
        let painted: SceneChunk[] = [];
        if (gpu) {
            try {
                const { count, uploaded } = gpu.draw(groundChunks, camX, camY, zoom, context.canvas.width, context.canvas.height,
                    state.timeMode, detail, measuredInk);
                painted = groundChunks.slice(0, count);
                gpuCanvas.hidden = false;
                // Pre-upload at most one full-tier exit beyond the camera, only on frames that did not already upload terrain.
                if (!uploaded) {
                    for (const district of fullTargets) {
                        if (ground.includes(district)) continue;
                        const cached = terrain.fullChunk(district);
                        if (cached && gpu.preupload(cached)) break;
                    }
                }
            } catch {
                gpuFallback();
            }
        }
        if (gpu) context.clearRect(0, 0, WIDTH, HEIGHT);
        else paintValleyBackdrop(context, state.timeMode, camX, camY);
        context.save();
        context.translate(WIDTH / 2, HEIGHT / 2);
        context.scale(zoom, zoom);
        context.translate(-camX, -camY);
        clippedTerrainTexels = 0;
        if (!gpu) {
            for (const chunk of groundChunks) {
                const result = paintVisibleTerrain(context, chunk, camX, camY, halfWidth, halfHeight);
                if (result.painted) painted.push(chunk);
                clippedTerrainTexels += result.clippedTexels;
                if (detail && detail.district === chunk.district) {
                    paintVisibleTerrain(context, { ...detail, layers: [] }, camX, camY, halfWidth, halfHeight);
                }
            }
        }
        // GPU mode measures the reduced rasters only: their ink bounds both tiers' textures.
        scanCoverage(gpu ? ground.flatMap((id) => terrain.reducedChunk(id) ?? []) : painted);
        recordPaintedTerrain(painted);
        const actors: Draw[] = [];
        const marks: Draw[] = [];
        const previous = state.zone;
        const hiRes = zoom > detailZoomThreshold;
        for (const { district } of chunks) {
            const [baseX, baseZ] = districts[district]!.origin;
            state.zone = district;
            const emitMark = (tile: Tile, paint: () => void, key?: string, revision = 0, rasterSize?: number,
                atlasPaint?: (atlas: import("./gpu-atlas").SpriteAtlas) => void) => {
                const markKey = spritesOnGpu && key ? `${district}:${key}` : undefined;
                const anchor = tileCenter(state, tile, groundHeight(district, ...tile));
                if (!visible(anchor, 55, 55)) return;
                if (markKey && !markKeys.has(markKey)) markKeys.set(markKey, {});
                marks.push({
                    depth: 0,
                    anchor,
                    rasterSize,
                    atlasPaint,
                    atlasCache: markKey ? { key: markKeys.get(markKey)!, revision: () => revision } : undefined,
                    paint: () => { state.zone = district; atGround(state, district, tile, paint); },
                });
            };
            paintDistrictLighting(state, now, emitMark);
            const localActors: DistrictDraw[] = [];
            if (district === state.zone) paintDistrictSigns(state, emitMark, localActors);
            paintDistrictActors(state, now, localActors, hiRes);
            paintRopeBridges(state, localActors);
            for (const actor of localActors) {
                const anchor = tileCenter(state, actor.tile, (actor.elevation ?? 0) + groundHeight(district, ...actor.tile));
                if (!visible(anchor, 70, 105)) continue;
                actors.push({
                    depth: actor.depth + baseX + baseZ, order: 0,
                    anchor,
                    atlasCache: actor.atlasCache,
                    atlasPaint: actor.atlasPaint,
                    rasterSize: actor.rasterSize,
                    paint: () => { state.zone = district; atGround(state, district, actor.tile, actor.paint); },
                });
            }
        }
        state.zone = previous;
        let moving = false;
        state.seeThrough = undefined;
        for (const [slot, confirmed] of state.avatars) {
            const track = displayAvatar(state, slot, confirmed);
            const [x, z] = avatarPosition(track, now, motion.matches);
            const lift = avatarLift(track, now, motion.matches);
            const anchor = projectWorld(x + .5, z + .5, lift);
            if (slot === state.ownSlot) {
                const [ax, ay] = anchor, half = localAvatarSize * .3;
                state.seeThrough = { left: ax - half, right: ax + half, top: ay - localAvatarSize, bottom: ay, depth: x + z + 1 };
            }
            if (!visible(anchor, 100, 100)) continue;
            actors.push({
                depth: x + z + 1 + (track.deck ? deckAvatarDepth : 0), order: 2, anchor, sprites: true,
                paint: () => paintAvatar(state, slot, track, x, z, now, lift, hiRes),
            });
            moving ||= !motion.matches && (avatarStrideActive(track, now) ||
                track.toolUse > 0 && now - track.toolStartedAt < TOOL_ANIMATION_MS);
        }
        const layers = selectLayers(chunks, camX, camY, halfWidth, halfHeight);
        const felledKeys = state.felled.length ? new Set(state.felled.map((t) => (t.zone << 12) | t.index)) : undefined;
        const drawables = mergeVisibleLayers(layers, actors, (layer) =>
            visible(layer.anchor, layerPadX, layerPadY) && (!felledKeys || layer.treeKey === undefined || !felledKeys.has(layer.treeKey)));
        if (gpu && spritesOnGpu) {
            try {
                const stage = stageForeground ??= createForegroundStaging();
                gpu.drawForeground(camX, camY, zoom, (atlas) =>
                    stage(atlas, state, [...marks, ...drawables], camX, camY, zoom));
            } catch {
                setGpuSprites(false);
            }
        }
        if (!spritesOnGpu) {
            for (const mark of marks) mark.paint();
            for (const drawable of drawables) drawable.paint();
        }
        state.zone = previous;
        if (state.avatars.size > 1 && !motion.matches && !state.reducedEffects) {
            const list = Array.from(state.avatars, ([slot, track]) => displayAvatar(state, slot, track));
            for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                    const a = avatarPosition(list[i]!, now, motion.matches);
                    const b = avatarPosition(list[j]!, now, motion.matches);
                    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= 2.2) {
                        const [ax, ay] = projectWorld(a[0] + .5, a[1] + .5, 28 + avatarLift(list[i]!, now, motion.matches));
                        const [bx, by] = projectWorld(b[0] + .5, b[1] + .5, 28 + avatarLift(list[j]!, now, motion.matches));
                        const mx = (ax + bx) / 2, my = (ay + by) / 2 - Math.abs(Math.sin(now / 520)) * 5;
                        ellipse(context, mx, my, 9, 9, "#f5be7a44");
                        ellipse(context, mx, my, 4, 4, "#f39da8dd");
                    }
                }
            }
        }
        if (!motion.matches && paintParticles) {
            const nightGlow = state.timeMode === "dusk" || state.timeMode === "starlight" || (state.zone === Zone.Farm && state.story?.stage === Stage.Dusk);
            for (let b = 0; b < (state.reducedEffects ? 2 : nightGlow ? 9 : 5); b++) {
                const bx = 220 + b * 82 + Math.sin(now / 1200 + b * 1.9) * 28;
                const by = 210 + (b % 3) * 85 + Math.cos(now / 900 + b * 2.3) * 18;
                if (nightGlow) {
                    const pulse = .55 + .45 * Math.sin(now / 320 + b * 1.7);
                    ellipse(context, bx, by, 7 * pulse, 7 * pulse, "#ffe88a38");
                    ellipse(context, bx, by, 2.4, 2.4, "#fff6beee");
                } else {
                    const wing = Math.abs(Math.sin(now / 140 + b)) * 3.5;
                    ellipse(context, bx - wing * .5, by, 2.2, 2.8, b % 2 ? "#f6dc90dd" : "#b8e0d8dd", -.4);
                    ellipse(context, bx + wing * .5, by, 2.2, 2.8, b % 2 ? "#fff2c2dd" : "#dff5f0dd", .4);
                }
            }
        }
        if (state.marker && (state.zone !== Zone.Farm || state.marker[0] !== CROP_TILE[0] || state.marker[1] !== CROP_TILE[1])) {
            const [mx, my] = tileCenter(state, state.marker, groundHeight(state.zone, ...state.marker));
            const x = state.zone === Zone.Farm && state.marker[0] === IONA[0] && state.marker[1] === IONA[1] ? mx + ionaStageOffsetX : mx;
            ellipse(context, x, my - 65, 7, 7, "#fff2b9");
            ellipse(context, x, my - 65, 3, 3, "#a97140");
        }
        const popupsActive = paintFloatingPopups(context, state.popups, now, motion.matches);
        context.restore();
        return moving || popupsActive;
    }

    return { draw, drewReduced: () => drewReduced, clippedTerrainTexels: () => clippedTerrainTexels, prepareEntry: terrain.prepareEntry,
        clearCamera() {
            scanCoverage([]);
            terrainDetail.clear();
            terrain.updateTargets([], new Set());
        },
        toggleGpuTerrain, toggleGpuSprites };
}
