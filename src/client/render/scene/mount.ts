import { Zone } from "../../../domain/map";
import { nearbyCrossingDistricts, surroundingDistricts, valleyAccess, type ValleyPosition, worldTile } from "../../../domain/valley-map";
import { creatureSprites } from "../creature-view";
import { warmAvatarFacings } from "../avatar/avatar-sprites";
import type { MovePreview, PreviewEnd } from "../../net/movement-preview";
import { movementPainted, sceneMeasure, traceScene } from "../../scene-performance";
import { hasAmbientAnimation } from "./ambient";
import { setMovePreview, syncAvatarTracks } from "./avatar-tracking";
import { createSceneCamera } from "./camera";
import { addLootPopup, type PopupTone } from "./popups";
import { createFrameResolution } from "./frame-resolution";
import { paintAtmosphere } from "./lighting";
import { paintRetroWorld } from "./retro";
import { avatarLift, avatarPosition, displayAvatar, HEIGHT, type SceneState, WIDTH } from "./projection";
import type { TerrainMode } from "./gpu-terrain";
import { createFireflyStudy } from "./firefly-study";
import { applySceneFrame, type SceneFrame } from "./scene-frame";
import { createStorybookRenderer } from "./storybook";
import { districtsForWorldRing } from "./world-chunk-grid";

const idlePaintInterval = 1000 / 30 - 1;

export function mountFarmScene(
    canvas: HTMLCanvasElement,
    harvest: () => void,
    onTileClick: (tile: ValleyPosition) => void,
    gpuCanvas: HTMLCanvasElement,
    reportTerrain: (mode: TerrainMode) => void,
    reportSprites: (active: boolean) => void,
) {
    const context = canvas.getContext("2d")!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const state: SceneState = {
        context,
        motion,
        sprites: creatureSprites(),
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

    let lastWarmKey = "";
    const storybook = createStorybookRenderer(state, gpuCanvas, reportTerrain, reportSprites);
    // Pre-bake Home Farm's ground off-thread immediately while the player is on the intro/picker screen.
    storybook.warmNext([Zone.Farm]);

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
        performance.measure("fablefurrow:district-paint", { start: districtCrossingAt, end: performance.now() });
        districtCrossingAt = undefined;
    }

    function finishTrace(start: number, focus: readonly number[] | undefined) {
        if (focus) movementPainted(focus[0]!, focus[1]!);
        sceneMeasure("scene-frame", start, { district: state.zone, retro: state.retroMode });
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
        const elapsed = previousFrame === undefined ? Infinity : now - previousFrame;
        previousFrame = now;
        updateResolution(elapsed);
        const sincePaint = now - state.paintedAt;
        const ambientDue = ambient() && sincePaint >= idlePaintInterval;
        if (state.dirty || ambientDue || continuingMotion) {
            const frameStarted = traceScene ? performance.now() : 0;
            state.dirty = false;
            state.paintedAt = now;
            const local = state.movePreview ?? (state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot));
            const focus = local && avatarPosition(local, now, motion.matches);
            const nearby = visibleDistricts();
            if (state.retroMode) {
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
            continuingMotion = storybook.draw(now, camera.follow(focus, motion.matches, lift), nearby, !fireflyStudy);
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
        if (camera.adjustZoom(event.deltaY)) invalidate();
    }, { passive: false });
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
        const { players, localSlot, story, retro, market, ferry } = frame;
        // A crossing is timed only between two frames that both had a local seat.
        const timedCrossing = localSlot !== undefined && state.ownSlot !== undefined;
        const applied = applySceneFrame(state, frame, performance.now());
        if (applied.crossed && timedCrossing) districtCrossingAt = performance.mark("fablefurrow:district-crossing").startTime;
        if (applied.changed) invalidate();
        if (applied.clearHover) setHover(false);

        syncAvatarTracks(state, players);
        const local = players.find(({ slot }) => slot === localSlot);
        if (local && !retro) {
            const avatar = state.avatars.get(local.slot)!;
            warmAvatarFacings(avatar.appearance, avatar.style, avatar.direction);
        }
        if (local && story && !retro) {
            const [wx, wz] = worldTile(local.zone, local.x, local.z);
            const warmKey = `${Math.floor(wx / 8)},${Math.floor(wz / 8)}:${story.stage}:${market}:${ferry}`;
            if (warmKey !== lastWarmKey) {
                lastWarmKey = warmKey;
                const ring = districtsForWorldRing(wx, wz, 2);
                const approaching = nearbyCrossingDistricts(local, valleyAccess(story, market, ferry), 7);
                storybook.warmNext([...ring, ...approaching]);
            }
        } else if (lastWarmKey !== "idle") {
            lastWarmKey = "idle";
            storybook.warmNext([]);
        }
    };
    function pushPopup(text: string, tone: PopupTone) {
        const track = state.movePreview ?? (state.ownSlot !== undefined ? state.avatars.get(state.ownSlot) : undefined);
        const now = performance.now();
        const [wx, wz] = track ? avatarPosition(track, now, motion.matches) : worldTile(state.zone, 6, 6);
        const origin = worldTile(state.zone, 0, 0);
        addLootPopup(state.popups, text, tone, wx, wz, state.zone, Math.round(wx - origin[0]), Math.round(wz - origin[1]), now);
        invalidate();
    }

    return {
        setScene, setMovePreview: (step?: MovePreview, end?: PreviewEnd) => setMovePreview(state, step, end),
        pushPopup, toggleGpuTerrain: storybook.toggleGpuTerrain, toggleGpuSprites: storybook.toggleGpuSprites,
    };
}
