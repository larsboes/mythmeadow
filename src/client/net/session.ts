import type { App } from "@dylanebert/shallot/app";
import type { Wardrobe } from "../../domain/characters";
import { homesteadIntent } from "../../domain/homestead-save";
import { isPersonalProgress } from "../../domain/personal-save";
import type { Tile } from "../../domain/map";
import { Result } from "../../domain/progression";
import { gateHint } from "../../domain/valley-gates";
import { gateAhead, routeTo, sameTile, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import type { SceneFrame } from "../render/scene/scene-frame";
import type { SavedProfile } from "../storage/profile";
import { createProgressSaver, type FarmEntry } from "./progress";
import { accountKey } from "../views/cloud-view";
import type { LocalRoom } from "./local-room";
import { loadRoomRuntime, mountMovementInput } from "./room";
import { movementSent, sceneMeasure, traceScene } from "../scene-performance";
import { confirmedStepAnimationMs, manualStepInterval, previewWindowMs, routeStepIntervalMs } from "../movement-timing";
import { predictStep, previewContinuousStep, previewResolved, type MovePreview, type PendingMovePreview, type PreviewEnd } from "./movement-preview";
import { createWalkRoute } from "./walk-route";

export type SceneUpdater = (frame: SceneFrame) => void;

/** The owner key that binds a homestead room to this browser's durable save; other entries play as guests. */
export function roomCredential(entry: FarmEntry) {
    return entry === "homestead" ? accountKey(true) : undefined;
}

export async function connectFarmSession(options: {
    code: string;
    /** A room hosted in this tab for solo play; omit to join `code` on the room server. */
    localRoom?: LocalRoom;
    appearance: number;
    clothing: Wardrobe;
    creator?: string;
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
    onRoomActive: (active: boolean) => void;
    onStatus: (text: string) => void;
    canMove: () => boolean;
    movementInput: ReturnType<typeof mountMovementInput>;
    getWalkTarget: () => ValleyPosition | undefined;
    clearWalkTarget: () => void;
}) {
    options.onStatus("Joining the farm…");
    const [{ createApp }, { client }, { farm, FarmSession }] = await loadRoomRuntime();
    const endpoint = new URL("/game", location.origin);
    endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    endpoint.searchParams.set("intent", "join");
    endpoint.searchParams.set("code", options.code);
    if (options.creator) endpoint.searchParams.set("creator", options.creator);

    const ownerKey = roomCredential(options.entry);
    const saveProgress = createProgressSaver(options.entry, options.savedProfile, options.onSaveProfile, options.onQueueCloud);
    const joined: App = await createApp({
        defaults: false,
        plugins: [options.localRoom?.plugin ?? client(farm, { url: endpoint.href, credential: ownerKey })],
    });
    let chosen = false;
    let entered = false;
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
    let latestSnapshot: FarmSnapshot | undefined;
    const predictionEnabled = new URLSearchParams(location.search).get("prediction") !== "0";

    const getClient = () => joined.world.resource(FarmSession).client;
    options.onBindClient(getClient);

    function startPreview(preview: MovePreview, now: number, connectionCurrent: () => boolean) {
        pendingPreview = { ...preview, expiresAt: now + previewWindowMs, connectionCurrent };
        options.setMovePreview(preview);
    }

    function sendManualStep(snapshot: FarmSnapshot, session: FarmClient, now: number) {
        const step = options.movementInput.currentStep(now);
        if (!step) return;
        if (!options.canMove() || snapshot.training.result === Result.Active) {
            options.movementInput.discardTap();
            return;
        }
        if (now < nextManualMoveAt) return;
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
        const connectionCurrent = session.move(step.dx, step.dz, step.running);
        if (!connectionCurrent) return;
        options.movementInput.discardTap();
        lastMove = now;
        nextManualMoveAt = now + manualStepInterval(step.running);
        walkFeedback = "";
        movementSent(step.dx, step.dz, step.pressedAt);
        if (!predictionEnabled || pendingPreview || !own) return;
        const preview = predictStep(own, step.dx, step.dz, step.running, access);
        if (preview) startPreview(preview, now, connectionCurrent);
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
        const connectionCurrent = session.move(dx, dz);
        if (!connectionCurrent) return;
        lastMove = performance.now();
        nextManualMoveAt = lastMove + manualStepInterval(false);
        walkRoute.sent(step, lastMove);
        movementSent(dx, dz);
        if (!predictionEnabled || pendingPreview) return;
        const preview = previewContinuousStep(own, step.to, dx, dz, false);
        if (preview) startPreview({ ...preview, durationMs: confirmedStepAnimationMs(false) }, lastMove, connectionCurrent);
    }

    options.movementInput.onPress(() => {
        const session = getClient();
        if (entered && latestSnapshot?.selected && session) sendManualStep(latestSnapshot, session, performance.now());
    });

    const update = (now: number) => {
        joined.world.step(previousFrame === undefined ? 0 : (now - previousFrame) / 1000);
        previousFrame = now;
        const session = getClient();
        session?.update();
        const snapshot = session?.snapshot();
        latestSnapshot = snapshot;
        if (!snapshot?.selected) {
            options.movementInput.discardTap();
            if (pendingPreview) {
                pendingPreview = undefined;
                options.setMovePreview(undefined, "reset");
            }
        }
        if (snapshot) {
            if (!chosen) {
                chosen = true;
                session!.chooseAppearance(options.appearance, options.clothing);
                if (options.entry !== "replay" && isPersonalProgress(options.savedProfile.personal)) session!.loadProfile(options.savedProfile.personal);
                const homestead = options.entry === "homestead" ? homesteadIntent(options.savedProfile.homestead) : undefined;
                if (homestead) session!.loadHomestead(homestead);
            }
            if (!snapshot.selected) {
                requestAnimationFrame(update);
                return;
            }
            if (!entered) {
                // The room can confirm the spawn while terrain warms. Only its first visible
                // district needs to be ready before we reveal the play shell.
                if (!options.prepareEntryTerrain(options.retroMode() ? undefined : snapshot.zone)) {
                    requestAnimationFrame(update);
                    return;
                }
                entered = true;
                performance.mark("fablefurrow:joined");
                performance.measure("fablefurrow:room-join", "fablefurrow:join-start", "fablefurrow:joined");
                options.onRoomActive(true);
                options.onEnterRoom(options.code, !options.localRoom);
                lastMove = -Infinity;
                nextManualMoveAt = -Infinity;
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
            const previewEnd = pendingPreview && previewResolved(pendingPreview, own, now);
            if (previewEnd) {
                pendingPreview = undefined;
                options.setMovePreview(undefined, previewEnd);
            }
            // The visual origin must reflect the latest confirmation before either input path predicts another step.
            sendRouteStep(snapshot, own, session!, now);
            sendManualStep(snapshot, session!, now);
        }
        requestAnimationFrame(update);
    };

    requestAnimationFrame(update);
}
