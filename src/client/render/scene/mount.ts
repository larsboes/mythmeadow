import { regions, type Tile, Zone } from "../../../domain/map";
import { distance, type StoryState } from "../../../domain/story";
import type { ValleyTime, ValleyWeather } from "../../../domain/valley-events";
import { nearbyCrossingDistricts, surroundingDistricts, valleyAccess, type ValleyPosition, worldTile } from "../../../domain/valley-map";
import type { PlayerPosition } from "../../../server/room/farm";
import { creatureSprites } from "../creature-view";
import { warmAvatarFacings } from "../avatar/avatar-sprites";
import type { MovePreview } from "../../net/movement-preview";
import { movementPainted, sceneMeasure, traceScene } from "../../scene-performance";
import { setMovePreview, syncAvatarTracks } from "./avatar-tracking";
import { createSceneCamera } from "./camera";
import { rillkinBank } from "./farm-details";
import { paintAtmosphere } from "./props";
import { paintRetroWorld } from "./retro";
import {
    avatarLift, avatarPosition, displayAvatar, type FarmView, HEIGHT, LIGHT_TRANSITION_MS, type SceneState, type TownFlags, WIDTH,
} from "./projection";
import type { TerrainMode } from "./gpu-terrain";
import { createFireflyStudy } from "./firefly-study";
import { createStorybookRenderer } from "./storybook";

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
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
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

    let districtCrossingAt: number | undefined;
    let previousFrame: number | undefined;
    let drawFrame: number | undefined;
    let ambientTimer: number | undefined;
    let slowFrames = 0;
    let fastFrames = 0;
    let renderScale = 1;
    let viewportScale = 1;
    let continuingMotion = false;
    const camera = createSceneCamera(canvas);

    const fireflyStudy = createFireflyStudy(canvas);
    motion.addEventListener("change", () => {
        invalidate();
        if (motion.matches) fireflyStudy?.hide();
    });
    new ResizeObserver(([entry]) => {
        const width = entry?.contentRect.width ?? 0;
        if (!width) return;
        // Scale up to 2x on HiDPI displays for sharp characters and text, while keeping fillrate bounded.
        const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        const scale = Math.min(dpr, Math.max(.6, Math.ceil(width * dpr / (WIDTH / 10)) / 10));
        if (viewportScale !== scale) {
            viewportScale = scale;
            invalidate();
        }
    }).observe(canvas);
    function visibleDistricts() {
        return surroundingDistricts(state.zone);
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

    function hasAmbientAnimation() {
        return !motion.matches && (state.weatherMode !== "clear" || Boolean(fireflyStudy) && !state.retroMode ||
            state.paintedAt < state.timeChangedAt + LIGHT_TRANSITION_MS || watchingRillkin() || nearFall());
    }

    /** A visible waterfall within a screen of the player keeps the scene animating. */
    function nearFall() {
        if (state.retroMode || state.reducedEffects || state.ownSlot === undefined) return false;
        const player = state.avatars.get(state.ownSlot);
        if (!player) return false;
        return regions[state.zone]!.falls.some(({ tile, toward: [dx, dz] }) =>
            (dx > 0 || dz > 0) && distance(player.x, player.z, worldTile(state.zone, ...tile)) <= 10);
    }

    function watchingRillkin() {
        if (state.retroMode || state.zone !== Zone.Farm || state.ownSlot === undefined) return false;
        const bank = rillkinBank(state.story);
        const player = state.avatars.get(state.ownSlot);
        return bank !== undefined && player !== undefined &&
            distance(player.x, player.z, worldTile(Zone.Farm, ...bank)) <= 3;
    }

    function scheduleNext() {
        if (state.dirty || continuingMotion) {
            requestDraw();
        } else {
            previousFrame = undefined;
            if (drawFrame === undefined && hasAmbientAnimation()) {
                const delay = idlePaintInterval - (performance.now() - state.paintedAt);
                ambientTimer = window.setTimeout(requestDraw, Math.max(0, delay - 8));
            }
        }
    }

    function draw(now: number) {
        drawFrame = undefined;
        const elapsed = previousFrame === undefined ? Infinity : now - previousFrame;
        previousFrame = now;
        if (!state.retroMode && state.ownSlot !== undefined && elapsed < 250) {
            if (elapsed > 25) {
                slowFrames++;
                fastFrames = 0;
            } else {
                slowFrames = Math.max(0, slowFrames - 1);
                fastFrames++;
            }
            if (slowFrames >= 12) state.reducedEffects = true;
            else if (fastFrames >= 180) state.reducedEffects = false;
        }
        const scale = state.retroMode ? 1 : Math.min(viewportScale, state.reducedEffects ? Math.min(1, viewportScale * .75) : viewportScale);
        if (renderScale !== scale) {
            canvas.width = WIDTH * scale;
            canvas.height = HEIGHT * scale;
            context.setTransform(scale, 0, 0, scale, 0, 0);
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = "high";
            renderScale = scale;
            state.dirty = true;
        }
        const sincePaint = now - state.paintedAt;
        const ambientDue = hasAmbientAnimation() && sincePaint >= idlePaintInterval;
        // Lower effects and backing resolution under load, not the rate of gameplay motion.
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

    const setScene = (
        next: FarmView, players: PlayerPosition[] = [], localSlot?: number,
        inReach = false, nextStory?: StoryState, nextMarker?: Tile,
        nextZone: number = Zone.Farm, nextDiscoveries = 0,
        nextGarden: number[] = [0, 0, 0, 0, 0], nextDecor: number[] = [0, 0, 0, 0], nextForage = 0,
        nextTown: TownFlags = { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
        nextTime: ValleyTime = "day",
        nextWeather: ValleyWeather = "clear",
        nextRetro = false, nextMarket = 0, nextFerry = 0,
    ) => {
        if (state.timeMode !== nextTime || state.weatherMode !== nextWeather || state.retroMode !== nextRetro || state.market !== nextMarket || state.ferry !== nextFerry ||
            state.town.bistro !== nextTown.bistro || state.town.atelier !== nextTown.atelier ||
            state.town.greenhouse !== nextTown.greenhouse || state.town.pavilion !== nextTown.pavilion) {
            if (state.timeMode !== nextTime) {
                state.previousTime = state.timeMode;
                state.timeMode = nextTime;
                state.timeChangedAt = performance.now();
            }
            state.weatherMode = nextWeather;
            state.retroMode = nextRetro;
            state.market = nextMarket;
            state.ferry = nextFerry;
            state.town = { ...nextTown };
            invalidate();
        }
        if (state.zone !== nextZone) {
            if (localSlot !== undefined && state.ownSlot !== undefined) {
                districtCrossingAt = performance.mark("fablefurrow:district-crossing").startTime;
            }
            state.zone = nextZone;
            setHover(false);
            invalidate();
        }
        if (state.discovered !== nextDiscoveries || state.collectedForage !== nextForage ||
            nextGarden.some((v, i) => v !== state.garden[i]) || nextDecor.some((v, i) => v !== state.decor[i])) {
            state.discovered = nextDiscoveries;
            state.collectedForage = nextForage;
            state.garden = nextGarden.slice();
            state.decor = nextDecor.slice();
            invalidate();
        }
        if (
            state.view !== next || state.ownSlot !== localSlot || state.canReachCrop !== inReach || state.marker !== nextMarker ||
            state.story?.stage !== nextStory?.stage || state.story?.channel !== nextStory?.channel ||
            state.story?.form !== nextStory?.form || state.story?.experience !== nextStory?.experience
        ) {
            state.story = nextStory;
            state.marker = nextMarker;
            state.view = next;
            state.ownSlot = localSlot;
            state.canReachCrop = inReach;
            invalidate();
            if (state.view !== "ready" || !state.canReachCrop) setHover(false);
        }

        syncAvatarTracks(state, players);
        const local = players.find(({ slot }) => slot === localSlot);
        if (local && !nextRetro) {
            const avatar = state.avatars.get(local.slot)!;
            warmAvatarFacings(avatar.appearance, avatar.style, avatar.direction);
        }
        if (local && nextStory && !nextRetro) {
            const approaching = nearbyCrossingDistricts(local, valleyAccess(nextStory, nextMarket, nextFerry), 7);
            storybook.warmNext(approaching);
        } else storybook.warmNext([]);
    };
    return {
        setScene, setMovePreview: (step?: MovePreview) => setMovePreview(state, step),
        toggleGpuTerrain: storybook.toggleGpuTerrain, toggleGpuSprites: storybook.toggleGpuSprites,
    };
}
