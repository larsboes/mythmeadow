import { startAmbience } from "./audio";
import { reserveFarmRoom, RoomError } from "./net/admission";
import { openLocalRoom, type LocalRoom } from "./net/local-room";
import type { FarmEntry } from "./net/progress";
import { loadRoomRuntime } from "./net/room";
import { connectFarmSession } from "./net/session";
import { loadLook } from "./storage/profile";
import type { mountPlayShell } from "./views/play-shell";
import type { mountStartEntry } from "./views/start-entry";
import type { mountWardrobeView } from "./views/wardrobe-view";

type ConnectionOptions = Parameters<typeof connectFarmSession>[0];
type SessionTarget = Pick<ConnectionOptions, "code" | "creator" | "credential" | "entry" | "localRoom" | "handoff">;

/** Reject missing or software WebGPU before claiming a seat or opening a local room. */
async function supportsWorld() {
    try {
        const adapter = await navigator.gpu?.requestAdapter();
        return !!adapter && !adapter.info?.isFallbackAdapter;
    } catch (error) {
        console.warn("3D view unavailable:", error);
        return false;
    }
}

function openError(error: unknown) {
    return error instanceof RoomError ? error.message : "Could not open your farm. Please try again.";
}

/** Own room admission and replace the active session only once its successor is ready. */
export function createFarmSessionLifecycle(options: {
    invitedRoom: string | null;
    soloRequested: boolean;
    canUseSaveKey: boolean;
    createCredential: () => string | undefined;
    /** A co-host grant opens the owner's record on the server, never a farm hosted in this tab. */
    requiresServer?: boolean;
    status: (text: string) => void;
    startEntry: Pick<ReturnType<typeof mountStartEntry>, "update" | "setBusy">;
    wardrobeView: Pick<ReturnType<typeof mountWardrobeView>, "getSelection" | "hasUnownedInStyle" | "buyMissingItems">;
    handoff: Pick<ReturnType<typeof mountPlayShell>["handoff"], "begin" | "pause" | "finish" | "focusInvite">;
    connection: Omit<ConnectionOptions, keyof SessionTarget | "appearance" | "clothing" | "onEnterRoom">;
    onEnterRoom: (room: { code: string; shared: boolean; entry: FarmEntry; handoff: boolean; canGoOnline: boolean }) => void;
}) {
    const { startEntry, wardrobeView, handoff, status, connection } = options;
    let entry: FarmEntry | undefined;
    let roomActive = false;
    let activeSession: Awaited<ReturnType<typeof connectFarmSession>> | undefined;
    let soloRoom: LocalRoom | undefined;

    async function openSession(target: SessionTarget, { appearance, style }: ReturnType<typeof loadLook>) {
        const session = await connectFarmSession({
            ...target,
            ...connection,
            appearance,
            clothing: style,
            onEnterRoom(code, shared) {
                options.onEnterRoom({ code, shared, entry: target.entry,
                    handoff: Boolean(target.handoff), canGoOnline: Boolean(target.localRoom?.credential) });
                roomActive = true;
                void startAmbience();
            },
        });
        activeSession?.dispose();
        soloRoom = target.localRoom;
        session.activate();
        activeSession = session;
    }

    async function start(mode: FarmEntry, withSavedLook = false, code = options.invitedRoom ?? undefined) {
        if (entry !== undefined) return;
        entry = mode;
        connection.movementInput.setJoining(true);
        startEntry.setBusy(true);
        performance.mark("mythmeadow:join-start");
        let localRoom: LocalRoom | undefined;
        try {
            if (!await supportsWorld()) {
                connection.movementInput.setJoining(false);
                connection.setScene("unavailable");
                return;
            }
            if (!withSavedLook && mode !== "replay" && wardrobeView.hasUnownedInStyle() && !wardrobeView.buyMissingItems()) {
                throw new RoomError("Some selected boutique items exceed your Crowns purse. Buy or swap them first.");
            }
            const look = withSavedLook ? loadLook() : wardrobeView.getSelection();
            status("Joining the farm…");
            const credential = mode === "homestead" ? options.createCredential() : undefined;
            let reservation: Awaited<ReturnType<typeof reserveFarmRoom>> | undefined;
            if (!code && !options.soloRequested) {
                try {
                    [reservation] = await Promise.all([reserveFarmRoom(), loadRoomRuntime()]);
                } catch {
                    // Without a room server, keep playing on this device; only an invite needs the server.
                }
            }
            if (!code && !reservation) {
                if (options.requiresServer && mode === "homestead") {
                    throw new RoomError("A co-host invite opens the farm on its server. Check that the server is running.");
                }
                if (!options.canUseSaveKey) throw new RoomError("Could not start a temporary chapter. Check that the LAN host is running.");
                localRoom = await openLocalRoom(credential);
            }
            await openSession({ code: localRoom?.code ?? reservation?.code ?? code!, creator: reservation?.creator,
                credential, localRoom, entry: mode }, look);
        } catch (error) {
            localRoom?.dispose();
            status(openError(error));
            entry = undefined;
            connection.movementInput.setJoining(false);
            startEntry.update(false);
            startEntry.setBusy(false);
        }
    }

    async function openToFriends() {
        const local = soloRoom;
        if (!local?.credential || !handoff.begin()) return;
        status("Opening your farm to friends…");
        try {
            const reservation = await reserveFarmRoom();
            roomActive = false;
            handoff.pause();
            const checkpoint = local.pause();
            const look = activeSession?.save() ?? loadLook();
            performance.mark("mythmeadow:join-start");
            await openSession({ ...reservation, credential: local.credential, entry: "homestead", handoff: { checkpoint } }, look);
        } catch (error) {
            local.resume();
            roomActive = true;
            status(`Still playing solo. ${openError(error)}`);
            return;
        } finally {
            handoff.finish(Boolean(soloRoom));
        }
        const url = new URL(location.href);
        url.searchParams.delete("solo");
        history.replaceState(history.state, "", url);
        status("Your farm is online. Share the room code in Menu.");
        handoff.focusInvite();
    }

    return {
        get hasEntry() { return entry !== undefined; },
        get active() { return roomActive; },
        canSave: () => entry !== "replay",
        start,
        openToFriends,
    };
}
