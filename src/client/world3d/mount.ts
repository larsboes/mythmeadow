import { Zone } from "../../domain/map";
import { type ValleyPosition, worldTile } from "../../domain/valley-map";
import type { MovePreview, PreviewEnd } from "../net/movement-preview";
import { movementPainted, traceScene } from "../scene-performance";
import { motion } from "../motion";
import { avatarPosition } from "./avatar-motion";
import { setMovePreview, syncAvatarTracks } from "./avatar-tracking";
import { addLootPopup, type PopupTone } from "./popups";
import { applySceneFrame, type SceneFrame } from "./scene-frame";
import { cameraAvatar, type SceneState } from "./scene-state";
import type { World3d } from "./scene";

// A frame's callbacks share this timestamp. Using wall time to splice a step
// advances the camera past the frame that is about to draw, then stalls it.
function animationTime() {
    const time = document.timeline.currentTime;
    return typeof time === "number" ? time : performance.now();
}

/**
 * Hold the scene state the room updates, and run the 3D world in `host` while a seat plays.
 * `unavailable` runs once when this browser cannot start the 3D world. The game has no other world view.
 */
export function mountFarmScene(
    host: HTMLElement,
    harvest: () => void,
    onTileClick: (tile: ValleyPosition) => void,
    unavailable: () => void,
) {
    const state: SceneState = {
        motion,
        avatars: new Map(),
        zone: Zone.Farm,
        discovered: 0,
        garden: [0, 0, 0, 0, 0],
        decor: [0, 0, 0, 0],
        collectedForage: 0,
        pickups: 0,
        felled: [],
        popups: [],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0, cottage: 0 },
        timeMode: "day",
        weatherMode: "clear",
        market: 0,
        ferry: 0,
        view: "preview",
        canReachCrop: false,
    };
    let failed = false;
    let wanted = false;
    let starting = false;
    let active: { world: World3d; canvas: HTMLCanvasElement } | undefined;
    let districtCrossingAt: number | undefined;

    /** Close the timing marks that wait for a drawn frame: a district crossing and a predicted step. */
    function afterStep() {
        if (districtCrossingAt !== undefined) {
            performance.measure("mythmeadow:district-paint", { start: districtCrossingAt, end: performance.now() });
            districtCrossingAt = undefined;
        }
        if (!traceScene) return;
        const local = cameraAvatar(state);
        if (local) movementPainted(...avatarPosition(local, animationTime(), motion.matches));
    }

    function fail(error?: unknown) {
        if (error) console.warn("3D view unavailable:", error);
        failed = true;
        host.dataset.world = "unavailable";
        unavailable();
    }

    async function start() {
        starting = true;
        const canvas = host.ownerDocument.createElement("canvas");
        canvas.id = "farm-world";
        canvas.setAttribute("aria-hidden", "true");
        try {
            // Check before downloading the engine. A software fallback adapter cannot hold a playable frame rate.
            const adapter = await navigator.gpu?.requestAdapter();
            if (!adapter || adapter.info?.isFallbackAdapter) return fail();
            const { mountWorld3d } = await import("./scene");
            if (!wanted) return;
            host.prepend(canvas);
            const world = await mountWorld3d(canvas, state, onTileClick, harvest, afterStep);
            if (!wanted) {
                world.dispose();
                canvas.remove();
                return;
            }
            active = { world, canvas };
            host.dataset.world = "3d";
        } catch (error) {
            canvas.remove();
            fail(error);
        } finally {
            starting = false;
        }
    }

    function sync(playing: boolean) {
        wanted = playing;
        if (wanted && !active && !starting && !failed) void start();
        if (!wanted && active) {
            active.world.dispose();
            active.canvas.remove();
            active = undefined;
            delete host.dataset.world;
        }
    }

    /** Apply one room snapshot. */
    function setScene(frame: SceneFrame) {
        // A crossing is timed only between two frames that both had a local seat.
        const timedCrossing = frame.localSlot !== undefined && state.ownSlot !== undefined;
        const crossed = applySceneFrame(state, frame);
        sync(frame.localSlot !== undefined);
        if (crossed && timedCrossing) districtCrossingAt = performance.mark("mythmeadow:district-crossing").startTime;
        syncAvatarTracks(state, frame.players, animationTime());
    }

    function pushPopup(text: string, tone: PopupTone) {
        const track = cameraAvatar(state);
        const now = performance.now();
        const [x, z] = track ? avatarPosition(track, now, motion.matches) : worldTile(state.zone, 6, 6);
        addLootPopup(state.popups, text, tone, x, z, now);
    }

    return {
        setScene,
        setMovePreview: (step?: MovePreview, end?: PreviewEnd) => setMovePreview(state, step, end, animationTime()),
        pushPopup,
    };
}
