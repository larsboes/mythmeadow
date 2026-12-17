import { Zone } from "../../../domain/map";
import { nearbyCrossingDistricts, surroundingDistricts, type ValleyPosition, worldTile } from "../../../domain/valley-map";
import { warmAvatarFacings } from "../avatar/avatar-sprites";
import type { MovePreview, PreviewEnd } from "../../net/movement-preview";
import { movementPainted, sceneMeasure, traceScene } from "../../scene-performance";
import { hasAmbientAnimation } from "./ambient";
import { setMovePreview, syncAvatarTracks } from "./avatar-tracking";
import { createSceneCamera } from "./camera";
import { addLootPopup, type PopupTone } from "./popups";
import { createFrameResolution } from "./frame-resolution";
import { motion } from "../../motion";
import { paintAtmosphere } from "./lighting";
import { paintRetroWorld } from "./retro";
import { avatarLift, avatarPosition } from "./avatar-motion";
import { cameraAvatar, displayAvatar, HEIGHT, type SceneState, WIDTH } from "./projection";
import type { TerrainMode } from "./gpu-terrain";
import { createFireflyStudy } from "./firefly-study";
import { applySceneFrame, type SceneFrame } from "./scene-frame";
import { createWorldView } from "./world-view";
import { createStorybookRenderer } from "./storybook";
import type { TerrainApproach } from "./terrain-residency";

const crossingWarmReach = 7;
const idlePaintInterval = 1000 / 30 - 1;

// A frame's callbacks share this timestamp. Using wall time to splice a step
// advances the camera past the frame that is about to draw, then stalls it.
function animationTime() {
    const time = document.timeline.currentTime;
    return typeof time === "number" ? time : performance.now();
}

export function mountFarmScene(
    canvas: HTMLCanvasElement,
    harvest: () => void,
    onTileClick: (tile: ValleyPosition) => void,
    gpuCanvas: HTMLCanvasElement,
    reportTerrain: (mode: TerrainMode) => void,
    reportSprites: (active: boolean) => void,
    reportWorld3d: (active: boolean) => void,
) {
    const context = canvas.getContext("2d")!;
    const state: SceneState = {
        context,
        motion,
        avatars: new Map(),
        zone: Zone.Farm,
        localProjection: false,
        discovered: 0,
        garden: [0, 0, 0, 0, 0],
        decor: [0, 0, 0, 0],
        collectedForage: 0,
        pickups: 0,
        felled: [],
        popups: [],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0, cottage: 0 },
        timeMode: "day",
        previousTime: "day",
        timeChangedAt: -Infinity,
        weatherMode: "clear",
        paintedAt: 0,
        reducedEffects: false,
        retroMode: false,
        market: 0,
        ferry: 0,
        view: "preview",
        hovered: false,
        dirty: true,
        invalidate,
        canReachCrop: false,
    };

    const storybook = createStorybookRenderer(state, gpuCanvas, reportTerrain, reportSprites);
    const world = createWorldView(canvas, state, onTileClick, harvest, (active) => {
        reportWorld3d(active);
        if (active) {
            // The fallback can stop preparing off-screen terrain once the 3D canvas is ready.
            storybook.clearCamera();
            gpuCanvas.hidden = true;
            fireflyStudy?.hide();
            context.clearRect(0, 0, WIDTH, HEIGHT);
        }
        invalidate();
    });
    let crossingKey = "";
    let approach: TerrainApproach | undefined;

    let districtCrossingAt: number | undefined;
    let previousFrame: number | undefined;
    let drawFrame: number | undefined;
    let ambientTimer: number | undefined;
    let continuingMotion = false;
    const camera = createSceneCamera(canvas);

    const fireflyStudy = createFireflyStudy(canvas);
    motion.addEventListener("change", () => {
        invalidate();
        if (motion.matches) fireflyStudy?.hide();
    });
    const updateResolution = createFrameResolution(canvas, state);

    function visibleDistricts() {
        return surroundingDistricts(state.zone, 10);
    }

    function finishDistrictPaint() {
        if (districtCrossingAt === undefined) return;
        performance.measure("mythmeadow:district-paint", { start: districtCrossingAt, end: performance.now() });
        districtCrossingAt = undefined;
    }

    function finishTrace(start: number, focus: readonly number[] | undefined) {
        if (focus) movementPainted(focus[0]!, focus[1]!);
        sceneMeasure("scene-frame", start, {
            district: state.zone, retro: state.retroMode, reduced: !state.retroMode && storybook.drewReduced(),
            clippedTerrainTexels: state.retroMode ? 0 : storybook.clippedTerrainTexels(),
        });
    }

    function requestDraw() {
        if (ambientTimer !== undefined) {
            clearTimeout(ambientTimer);
            ambientTimer = undefined;
        }
        drawFrame ??= requestAnimationFrame(draw);
    }

    function invalidate() {
        state.dirty = true;
        requestDraw();
    }

    const ambient = () => hasAmbientAnimation(state, motion.matches, Boolean(fireflyStudy));

    function scheduleNext() {
        if (state.dirty || continuingMotion) {
            requestDraw();
        } else {
            previousFrame = undefined;
            if (drawFrame === undefined && ambient()) {
                const delay = idlePaintInterval - (performance.now() - state.paintedAt);
                ambientTimer = window.setTimeout(requestDraw, Math.max(0, delay - 8));
            }
        }
    }

    function draw(now: number) {
        drawFrame = undefined;
        if (world.active) return;
        const elapsed = previousFrame === undefined ? Infinity : now - previousFrame;
        previousFrame = now;
        updateResolution(elapsed);
        const sincePaint = now - state.paintedAt;
        const ambientDue = ambient() && sincePaint >= idlePaintInterval;
        if (state.dirty || ambientDue || continuingMotion) {
            const frameStarted = traceScene ? performance.now() : 0;
            state.dirty = false;
            state.paintedAt = now;
            const local = cameraAvatar(state);
            const focus = local && avatarPosition(local, now, motion.matches);
            const nearby = visibleDistricts();
            if (state.retroMode) {
                storybook.clearCamera();
                gpuCanvas.hidden = true;
                context.fillStyle = "#22362a";
                context.fillRect(0, 0, WIDTH, HEIGHT);
                context.save();
                context.translate(...camera.followRetro(focus ?? [6.5, 6.5]));
                const previous = state.zone;
                for (const district of nearby) {
                    state.zone = district;
                    paintRetroWorld(state, now);
                }
                state.zone = previous;
                context.restore();
                paintAtmosphere(state, now);
                fireflyStudy?.hide();
                finishDistrictPaint();
                if (traceScene) finishTrace(frameStarted, focus);
                continuingMotion = !motion.matches && Array.from(state.avatars, ([slot, confirmed]) => displayAvatar(state, slot, confirmed))
                    .some((track) => {
                        const [x, z] = avatarPosition(track, now, false);
                        return x !== track.x || z !== track.z;
                    });
                scheduleNext();
                return;
            }
            const lift = local ? avatarLift(local, now, motion.matches) : 0;
            continuingMotion = storybook.draw(now, camera.follow(focus, motion.matches, lift), nearby, !fireflyStudy, approach);
            paintAtmosphere(state, now);
            if (motion.matches) fireflyStudy?.hide();
            else fireflyStudy?.draw(now);
            finishDistrictPaint();
            if (traceScene) finishTrace(frameStarted, focus);
        }
        scheduleNext();
    }

    function setHover(value: boolean) {
        if (state.hovered === value) return;
        state.hovered = value;
        invalidate();
        canvas.style.cursor = state.hovered ? "pointer" : "";
    }

    const hitsCrop = (event: MouseEvent) => !state.retroMode && state.zone === Zone.Farm &&
        state.view === "ready" && state.canReachCrop && camera.cropAt(event);
    canvas.addEventListener("pointermove", (event) => setHover(hitsCrop(event)));
    canvas.addEventListener("pointerleave", () => setHover(false));
    canvas.addEventListener("wheel", (event) => {
        if (state.retroMode) return;
        event.preventDefault();
        if (camera.adjustZoom(event.deltaY, event.ctrlKey)) invalidate();
    }, { passive: false });
    window.addEventListener("keydown", (event) => {
        if (world.active || state.retroMode || event.metaKey || event.ctrlKey || event.altKey) return;
        const target = event.target as HTMLElement | null;
        if (target && (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
        if (document.querySelector("dialog[open]")) return;
        let changed = false;
        if (event.key === "+" || event.key === "=") changed = camera.stepZoom(1.28);
        else if (event.key === "-" || event.key === "_") changed = camera.stepZoom(1 / 1.28);
        else if (event.key === "0") changed = camera.resetZoom();
        else return;
        event.preventDefault();
        if (changed) invalidate();
    });
    canvas.addEventListener("click", (event) => {
        if (hitsCrop(event)) {
            harvest();
            return;
        }
        const tile = camera.tileAt(event);
        if (tile) onTileClick(tile);
    });
    requestDraw();

    /** Apply one room snapshot, then keep nearby districts and the local avatar's facings warm. */
    const setScene = (frame: SceneFrame) => {
        const { players, localSlot, retro, access } = frame;
        // A crossing is timed only between two frames that both had a local seat.
        const timedCrossing = localSlot !== undefined && state.ownSlot !== undefined;
        const applied = applySceneFrame(state, frame, performance.now());
        world.sync(localSlot !== undefined && !retro);
        if (applied.crossed && timedCrossing) districtCrossingAt = performance.mark("mythmeadow:district-crossing").startTime;
        if (applied.changed) invalidate();
        if (applied.clearHover) setHover(false);

        syncAvatarTracks(state, players, animationTime());
        const local = players.find(({ slot }) => slot === localSlot);
        if (!local || retro || world.active) {
            approach = undefined;
            crossingKey = "";
            return;
        }
        const { appearance, style, direction } = state.avatars.get(local.slot)!;
        warmAvatarFacings(appearance, style, direction);
        const key = `${local.zone}:${local.x},${local.z}:${Object.values(access).map(Number).join("")}`;
        const crossings = key === crossingKey && approach ? approach.crossings :
            nearbyCrossingDistricts(local, access, crossingWarmReach);
        crossingKey = key;
        approach = { avatar: { x: local.x, z: local.z, direction }, crossings };
    };
    function pushPopup(text: string, tone: PopupTone) {
        const track = cameraAvatar(state);
        const now = performance.now();
        const [wx, wz] = track ? avatarPosition(track, now, motion.matches) : worldTile(state.zone, 6, 6);
        const origin = worldTile(state.zone, 0, 0);
        addLootPopup(state.popups, text, tone, wx, wz, state.zone, Math.round(wx - origin[0]), Math.round(wz - origin[1]), now);
        invalidate();
    }

    return {
        setScene, prepareEntryTerrain: storybook.prepareEntry,
        setMovePreview: (step?: MovePreview, end?: PreviewEnd) => setMovePreview(state, step, end, animationTime()),
        pushPopup, toggleGpuTerrain: storybook.toggleGpuTerrain, toggleGpuSprites: storybook.toggleGpuSprites,
    };
}
