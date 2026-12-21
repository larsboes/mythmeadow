import type { Plugin } from "@dylanebert/shallot/app";
import { homeEcho } from "../../domain/bell";
import { readWardrobe, type Wardrobe } from "../../domain/characters";
import { homesteadIntent } from "../../domain/homestead-save";
import { isPersonalProgress } from "../../domain/personal-save";
import type { Tile } from "../../domain/map";
import { valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { checkpointPayload, type Checkpoint } from "../../game/checkpoint";
import type { FarmClient, FarmSnapshot } from "../../game/schema";
import type { SceneFrame } from "../world3d/scene-frame";
import type { SavedProfile } from "../storage/profile";
import { createProgressSaver, type FarmEntry } from "./progress";
import { roomDeadline, RoomError, roomRefusal, roomUnavailable, waitForRoom } from "./admission";
import type { LocalRoom } from "./local-room";
import { loadRoomRuntime, mountMovementInput } from "./room";
import { sceneMeasure, sessionProfile, traceScene } from "../scene-performance";
import type { MovePreview, PreviewEnd } from "./movement-preview";
import { createStepSender } from "./step-sender";

type SceneUpdater = (frame: SceneFrame | "unavailable") => void;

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
    let previousFrame: number | undefined;
    /** Wall-clock start of the previous frame; the tap buffer needs stalls that rAF timestamps hide. */
    let previousFrameStarted: number | undefined;
    let lastUiAt = -Infinity;
    let lastHudSnapshot: FarmSnapshot | undefined;
    let lastHudContext = -1;
    let lastHudFeedback = "";
    let lastSceneSnapshot: FarmSnapshot | undefined;
    let lastSceneMarker: Tile | undefined;
    let activeMarker: Tile | undefined;
    let latestSnapshot: FarmSnapshot | undefined;
    const steps = createStepSender(options);

    const getClient = () => joined.world.resource(FarmSession).client;

    function dispose() {
        if (disposed) return;
        disposed = true;
        cancelAnimationFrame(frame);
        options.localRoom?.dispose();
        joined.dispose();
    }

    const update = (now: number) => {
        if (disposed) return;
        frame = requestAnimationFrame(update);
        const started = sessionProfile ? performance.now() : 0;
        joined.world.step(previousFrame === undefined ? 0 : (now - previousFrame) / 1000);
        previousFrame = now;
        const frameStarted = performance.now();
        options.movementInput.frame(previousFrameStarted === undefined ? 0 : frameStarted - previousFrameStarted);
        previousFrameStarted = frameStarted;
        const session = getClient();
        session?.update();
        const snapshot = session?.snapshot();
        latestSnapshot = snapshot;
        if (entered && !snapshot?.selected) {
            steps.reset();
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
                resolveReady();
                return;
            }

            const own = snapshot.players.find((player) => player.slot === snapshot.ownSlot);
            const hudContext = options.hudContext();
            if (now - lastUiAt >= 45 && (snapshot !== lastHudSnapshot || hudContext !== lastHudContext || steps.feedback() !== lastHudFeedback)) {
                lastUiAt = now;
                if (own && snapshot !== lastHudSnapshot) saveProgress(snapshot, own);
                const hudStarted = traceScene ? performance.now() : 0;
                activeMarker = options.onUpdateHud(snapshot, session!, steps.feedback());
                if (traceScene) sceneMeasure("hud-update", hudStarted, { district: snapshot.zone });
                lastHudSnapshot = snapshot;
                lastHudContext = hudContext;
                lastHudFeedback = steps.feedback();
                steps.settleFeedback(now);
            }
            if (snapshot !== lastSceneSnapshot || activeMarker !== lastSceneMarker) {
                const atmo = snapshot.atmosphere;
                options.setScene({
                    view: snapshot.harvested ? "harvested" : "ready",
                    players: snapshot.players, localSlot: snapshot.ownSlot, inReach: snapshot.canReachCrop,
                    story: snapshot.story, marker: activeMarker, zone: snapshot.zone,
                    discovered: snapshot.discovered, garden: snapshot.garden, decor: snapshot.decor, showcaseSlot: snapshot.showcase?.slot,
                    lessons: snapshot.lessons, supper: snapshot.supper, supperSpot: snapshot.supperSpot, supperProposal: snapshot.supperProposal,
                    bellSite: snapshot.bellSite, homeEcho: homeEcho(snapshot.story, snapshot),
                    forage: snapshot.collectedForage, town: snapshot.town, time: atmo.time, weather: atmo.weather,
                    market: snapshot.market, ferry: snapshot.ferry,
                    access: valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster),
                    pickups: snapshot.pickups, felled: snapshot.felled,
                });
                lastSceneSnapshot = snapshot;
                lastSceneMarker = activeMarker;
            }
            // rAF timestamps describe the start of the frame, even after earlier callbacks stalled it.
            // Pace sends on the same wall clock as the keydown path, not on that stale timestamp.
            const moveNow = performance.now();
            steps.resolvePreview(own, moveNow);
            // The visual origin must reflect the latest confirmation before either input path predicts another step.
            steps.sendRouteStep(snapshot, own, session!, moveNow);
            steps.sendManualStep(snapshot, session!, moveNow);
            if (sessionProfile) {
                sessionProfile.updates++;
                sessionProfile.updateMs += performance.now() - started;
            }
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
                if (latestSnapshot?.selected && session) steps.sendManualStep(latestSnapshot, session, performance.now());
            });
            performance.mark("mythmeadow:joined");
            performance.measure("mythmeadow:room-join", "mythmeadow:join-start", "mythmeadow:joined");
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
