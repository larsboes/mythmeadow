import type { Plugin } from "@dylanebert/shallot/app";
import { readWardrobe, type Wardrobe } from "../../domain/characters";
import { homesteadIntent } from "../../domain/homestead-save";
import { isPersonalProgress } from "../../domain/personal-save";
import type { Tile } from "../../domain/map";
import { Result } from "../../domain/progression";
import { gateHint } from "../../domain/valley-gates";
import { gateAhead, routeTo, sameTile, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { checkpointPayload, type Checkpoint } from "../../game/checkpoint";
import type { FarmClient, FarmSnapshot, MoveRequest } from "../../game/schema";
import type { SceneFrame } from "../render/scene/scene-frame";
import type { SavedProfile } from "../storage/profile";
import { createProgressSaver, type FarmEntry } from "./progress";
import { roomDeadline, RoomError, roomRefusal, roomUnavailable, waitForRoom } from "./admission";
import type { LocalRoom } from "./local-room";
import { loadRoomRuntime, mountMovementInput } from "./room";
import { movementSent, sceneMeasure, traceScene } from "../scene-performance";
import { confirmedStepAnimationMs, manualStepInterval, previewWindowMs, routeStepIntervalMs } from "../movement-timing";
import { predictStep, previewContinuousStep, previewResolved, type MovePreview, type PendingMovePreview, type PreviewEnd } from "./movement-preview";
import type { RetryTap } from "./movement-intent";
import { createWalkRoute } from "./walk-route";

export type SceneUpdater = (frame: SceneFrame) => void;

/** Prepare a confirmed session without taking over the HUD or shared input until activated. */
export async function connectFarmSession(options: {
    code: string;
    /** A room hosted in this tab for solo play; omit to join `code` on the room server. */
    localRoom?: LocalRoom;
    appearance: number;
    clothing: Wardrobe;
    creator?: string;
    credential?: string;
    /** Never fall back to the browser profile's untimed world during a handoff. */
    handoff?: { checkpoint?: Checkpoint };
    entry: FarmEntry;
    savedProfile: SavedProfile;
    retroMode: () => boolean;
    prepareEntryTerrain: (district: number | undefined) => boolean;
    setScene: SceneUpdater;
    setMovePreview: (step?: MovePreview, end?: PreviewEnd) => void;
    onEnterRoom: (code: string, shared: boolean) => void;
    onBindClient: (getClient: () => FarmClient | undefined) => void;
    hudContext: () => number;
    onUpdateHud: (snapshot: FarmSnapshot, client: FarmClient, walkFeedback: string) => Tile | undefined;
    onSaveProfile: (saved: boolean) => void;
    onQueueCloud: () => void;
    canMove: () => boolean;
    movementInput: ReturnType<typeof mountMovementInput>;
    getWalkTarget: () => ValleyPosition | undefined;
    clearWalkTarget: () => void;
}) {
    const transfer = options.handoff?.checkpoint && checkpointPayload(options.handoff.checkpoint);
    if (options.handoff?.checkpoint && !transfer) throw new RoomError("This solo checkpoint is invalid and could not be opened online.");
    const [{ createApp }, { client }, { farm, FarmSession }] = await loadRoomRuntime();
    const endpoint = new URL("/game", location.origin);
    endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    endpoint.searchParams.set("intent", "join");
    endpoint.searchParams.set("code", options.code);
    if (options.creator) endpoint.searchParams.set("creator", options.creator);

    let admissionError: Error | undefined;
    let rejectReady: ((error: Error) => void) | undefined;
    const remote = options.localRoom ? undefined : client(farm, {
        url: endpoint.href,
        credential: options.credential,
        onError(error) {
            admissionError = roomRefusal(error);
            rejectReady?.(admissionError);
        },
    });
    const plugin: Plugin | undefined = remote && {
        ...remote,
        initialize: (world, report) => waitForRoom(Promise.resolve(remote.initialize!(world, report))),
    };
    const joined = await createApp({ defaults: false, plugins: [options.localRoom?.plugin ?? plugin!] }).catch((error) => {
        throw remote ? admissionError ?? roomUnavailable() : error;
    });
    const saveProgress = createProgressSaver(options.entry, options.savedProfile, options.onSaveProfile, options.onQueueCloud);
    let chosen = false;
    let entered = false;
    let frame = 0;
    let disposed = false;
    let resolveReady!: () => void;
    const ready = new Promise<void>((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    const deadline = roomDeadline();
    const onTimeout = () => rejectReady?.(roomUnavailable());
    deadline.signal.addEventListener("abort", onTimeout, { once: true });
    const stopDeadline = () => {
        deadline.cancel();
        deadline.signal.removeEventListener("abort", onTimeout);
    };
    if (admissionError) rejectReady?.(admissionError);
    let lastMove = -Infinity;
    let nextManualMoveAt = -Infinity;
    let previousFrame: number | undefined;
    let lastUiAt = -Infinity;
    let lastHudSnapshot: FarmSnapshot | undefined;
    let lastHudContext = -1;
    let lastHudFeedback = "";
    let lastSceneSnapshot: FarmSnapshot | undefined;
    let lastSceneRetro = false;
    let lastSceneMarker: Tile | undefined;
    let activeMarker: Tile | undefined;
    let walkFeedback = "";
    const walkRoute = createWalkRoute((from, to, access) => {
        const started = traceScene ? performance.now() : 0;
        const path = routeTo(from, to, access);
        if (traceScene) sceneMeasure("route-plan", started, { from: from.zone, to: to.zone });
        return path;
    });
    let pendingPreview: PendingMovePreview | undefined;
    let pendingTap: { request: MoveRequest; retry: RetryTap; expiresAt: number } | undefined;
    let latestSnapshot: FarmSnapshot | undefined;
    const predictionEnabled = new URLSearchParams(location.search).get("prediction") !== "0";

    const getClient = () => joined.world.resource(FarmSession).client;

    function dispose() {
        if (disposed) return;
        disposed = true;
        cancelAnimationFrame(frame);
        options.localRoom?.dispose();
        joined.dispose();
    }

    function startPreview(preview: MovePreview, now: number, request: MoveRequest) {
        pendingPreview = { ...preview, expiresAt: now + previewWindowMs, request };
        options.setMovePreview(preview);
    }

    function sendManualStep(snapshot: FarmSnapshot, session: FarmClient, now: number) {
        let step = options.movementInput.currentStep(now);
        if (snapshot.training.result === Result.Active) {
            options.movementInput.discardTap();
            pendingTap = undefined;
            return;
        }
        if (now < nextManualMoveAt) return;
        if (pendingTap) {
            if (now >= pendingTap.expiresAt || !pendingTap.request.connectionCurrent()) pendingTap = undefined;
            else if (pendingTap.request.cooldownRejected()) {
                const retried = pendingTap.retry(now);
                pendingTap = undefined;
                if (retried) {
                    if (traceScene) sceneMeasure("movement-tap-retry", now);
                    step = options.movementInput.currentStep(now);
                }
            }
        }
        if (!step) return;
        const own = snapshot.players.find(({ slot }) => slot === snapshot.ownSlot);
        const access = valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster);
        const gate = own && gateAhead(own, step.dx, step.dz, access);
        if (gate) {
            // The room would refuse the step anyway; say what opens the way instead.
            options.movementInput.discardTap();
            nextManualMoveAt = now + manualStepInterval(step.running);
            walkFeedback = gateHint(gate);
            return;
        }
        const request = session.move(step.dx, step.dz, step.running);
        if (!request) return;
        lastMove = performance.now();
        const retry = options.movementInput.consumeTap(step.running);
        pendingTap = retry && { request, retry, expiresAt: lastMove + previewWindowMs };
        nextManualMoveAt = lastMove + manualStepInterval(step.running);
        walkFeedback = "";
        if (traceScene) sceneMeasure("manual-step-send", lastMove);
        movementSent(step.dx, step.dz, step.pressedAt);
        if (!predictionEnabled || pendingPreview || !own) return;
        const preview = predictStep(own, step.dx, step.dz, step.running, access);
        if (preview) startPreview(preview, lastMove, request);
    }

    function sendRouteStep(snapshot: FarmSnapshot, own: FarmSnapshot["players"][number] | undefined, session: FarmClient, now: number) {
        const target = options.getWalkTarget();
        if (!target) { walkRoute.clear(); return; }
        options.movementInput.discardTap();
        if (!own || options.movementInput.currentStep(now) || !options.canMove()) return;
        walkFeedback = "";
        if (sameTile(own, target) || snapshot.training.result === Result.Active) {
            options.clearWalkTarget();
            walkRoute.clear();
            return;
        }
        if (now - lastMove < routeStepIntervalMs) return;
        const step = walkRoute.next(own, target, valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster), now);
        if (step === "unreachable") {
            walkFeedback = "No walking route to that spot.";
            options.clearWalkTarget();
            walkRoute.clear();
            return;
        }
        if (!step) return;
        const [dx, dz] = step.direction;
        const request = session.move(dx, dz);
        if (!request) return;
        lastMove = performance.now();
        nextManualMoveAt = lastMove + manualStepInterval(false);
        walkRoute.sent(step, lastMove, request.cooldownRejected);
        movementSent(dx, dz);
        if (!predictionEnabled || pendingPreview) return;
        const preview = previewContinuousStep(own, step.to, dx, dz, false);
        if (preview) startPreview({ ...preview, durationMs: confirmedStepAnimationMs(false) }, lastMove, request);
    }

    const update = (now: number) => {
        if (disposed) return;
        frame = requestAnimationFrame(update);
        joined.world.step(previousFrame === undefined ? 0 : (now - previousFrame) / 1000);
        previousFrame = now;
        const session = getClient();
        session?.update();
        const snapshot = session?.snapshot();
        latestSnapshot = snapshot;
        if (entered && !snapshot?.selected) {
            options.movementInput.discardTap();
            pendingTap = undefined;
            if (pendingPreview) {
                pendingPreview = undefined;
                options.setMovePreview(undefined, "reset");
            }
        }
        if (snapshot) {
            if (!chosen) {
                chosen = true;
                if (options.entry !== "replay" && isPersonalProgress(options.savedProfile.personal)) session!.loadProfile(options.savedProfile.personal);
                const homestead = options.handoff ? transfer
                    : options.entry === "homestead" ? homesteadIntent(options.savedProfile.homestead) : undefined;
                if (homestead) session!.loadHomestead(homestead);
                // Selection is the last hydration intent. The owner can transfer only before it.
                session!.chooseAppearance(options.appearance, options.clothing);
            }
            if (!snapshot.selected) return;
            if (!entered) {
                stopDeadline();
                // Only the first visible district needs to be ready before we reveal the play shell.
                if (options.prepareEntryTerrain(options.retroMode() ? undefined : snapshot.zone)) resolveReady();
                return;
            }

            const own = snapshot.players.find((player) => player.slot === snapshot.ownSlot);
            const hudContext = options.hudContext();
            if (now - lastUiAt >= 45 && (snapshot !== lastHudSnapshot || hudContext !== lastHudContext || walkFeedback !== lastHudFeedback)) {
                lastUiAt = now;
                if (own && snapshot !== lastHudSnapshot) saveProgress(snapshot, own);
                const hudStarted = traceScene ? performance.now() : 0;
                activeMarker = options.onUpdateHud(snapshot, session!, walkFeedback);
                if (traceScene) sceneMeasure("hud-update", hudStarted, { district: snapshot.zone });
                lastHudSnapshot = snapshot;
                lastHudContext = hudContext;
                lastHudFeedback = walkFeedback;
                if (walkFeedback && (options.getWalkTarget() || now - lastMove < 220)) walkFeedback = "";
            }
            const retro = options.retroMode();
            if (snapshot !== lastSceneSnapshot || retro !== lastSceneRetro || activeMarker !== lastSceneMarker) {
                const atmo = snapshot.atmosphere;
                options.setScene({
                    view: snapshot.harvested ? "harvested" : "ready",
                    players: snapshot.players, localSlot: snapshot.ownSlot, inReach: snapshot.canReachCrop,
                    story: snapshot.story, marker: activeMarker, zone: snapshot.zone,
                    discovered: snapshot.discovered, garden: snapshot.garden, decor: snapshot.decor,
                    forage: snapshot.collectedForage, town: snapshot.town, time: atmo.time, weather: atmo.weather,
                    retro, market: snapshot.market, ferry: snapshot.ferry,
                    access: valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster),
                    pickups: snapshot.pickups, felled: snapshot.felled,
                });
                lastSceneSnapshot = snapshot;
                lastSceneRetro = retro;
                lastSceneMarker = activeMarker;
            }
            // rAF timestamps describe the start of the frame, even after earlier callbacks stalled it.
            // Pace sends on the same wall clock as the keydown path, not on that stale timestamp.
            const moveNow = performance.now();
            const previewEnd = pendingPreview && previewResolved(pendingPreview, own, moveNow);
            if (previewEnd) {
                pendingPreview = undefined;
                options.setMovePreview(undefined, previewEnd);
            }
            // The visual origin must reflect the latest confirmation before either input path predicts another step.
            sendRouteStep(snapshot, own, session!, moveNow);
            sendManualStep(snapshot, session!, moveNow);
        }
    };

    frame = requestAnimationFrame(update);
    try {
        await ready;
    } catch (error) {
        dispose();
        throw error;
    } finally {
        stopDeadline();
        rejectReady = undefined;
    }
    return {
        activate() {
            entered = true;
            options.onBindClient(getClient);
            options.movementInput.onPress(() => {
                const session = getClient();
                if (latestSnapshot?.selected && session) sendManualStep(latestSnapshot, session, performance.now());
            });
            performance.mark("fablefurrow:joined");
            performance.measure("fablefurrow:room-join", "fablefurrow:join-start", "fablefurrow:joined");
            options.onEnterRoom(options.code, !options.localRoom);
        },
        save() {
            const own = latestSnapshot?.players.find((player) => player.slot === latestSnapshot?.ownSlot);
            if (!latestSnapshot || !own) return;
            saveProgress(latestSnapshot, own);
            return { appearance: own.appearance, style: readWardrobe(own) };
        },
        dispose,
    };
}
