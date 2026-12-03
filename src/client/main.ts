import type { ValleyPosition } from "../domain/valley-map";
import { isSoundEnabled, playChime, setSoundEnabled, startAmbience } from "./audio";
import { reserveFarmRoom, RoomError } from "./net/admission";
import type { FarmEntry } from "./net/progress";
import { loadRoomRuntime, mountMovementInput } from "./net/room";
import { openLocalRoom, type LocalRoom } from "./net/local-room";
import { connectFarmSession } from "./net/session";
import { warmAvatarFacings } from "./render/avatar/avatar-sprites";
import { mountFarmScene } from "./render/scene/mount";
import { knowsHomestead, loadLook, loadSavedProfile } from "./storage/profile";
import { setText } from "./ui/dom";
import { statusText } from "./ui/status";
import { mountKeyboardShortcuts } from "./shortcuts";
import { accountKey, mountCloudSave } from "./views/cloud-view";
import { mountHudView } from "./views/hud-view";
import { mountIntroScene } from "./views/intro-view";
import { mountInviteButton } from "./views/invite-button";
import { mountPlayShell } from "./views/play-shell";
import { mountTouchControls } from "./views/touch-controls";
import { mountViewControls } from "./views/view-mode";
import { mountWardrobeView } from "./views/wardrobe-view";

const status = document.querySelector<HTMLParagraphElement>("#status")!;
const announceStatus = statusText(status);
const create = document.querySelector<HTMLButtonElement>("#create")!;
const freshRoom = document.querySelector<HTMLButtonElement>("#fresh-room")!;
const picker = document.querySelector<HTMLElement>("#picker")!;
const inviteHome = document.querySelector<HTMLAnchorElement>("#invite-home")!;
const soundToggle = document.querySelector<HTMLButtonElement>("#sound-toggle")!;
const toggleIntro = document.querySelector<HTMLButtonElement>("#toggle-intro")!;
const introGuide = document.querySelector<HTMLElement>("#intro-guide")!;
const introCanvas = document.querySelector<HTMLCanvasElement>("#intro-canvas")!;
const enterValley = document.querySelector<HTMLButtonElement>("#enter-valley")!;
const continueFarm = document.querySelector<HTMLButtonElement>("#continue-farm")!;
const saveStatus = document.querySelector<HTMLElement>("#save-status")!;
const farmSection = document.querySelector<HTMLElement>("#farm-section")!;
const canvas = document.querySelector<HTMLCanvasElement>("#farm-scene")!;
const gpuCanvas = document.querySelector<HTMLCanvasElement>("#farm-terrain")!;
const joinForm = document.querySelector<HTMLFormElement>("#join-code")!;
const joinInput = joinForm.querySelector<HTMLInputElement>("#room-code-input")!;
const goOnline = farmSection.querySelector<HTMLButtonElement>("#go-online")!;
const copyInvite = farmSection.querySelector<HTMLButtonElement>("#copy")!;
const roomCode = farmSection.querySelector<HTMLElement>("#room-code")!;
const showInvite = mountInviteButton(copyInvite, roomCode);
const pageParams = new URL(location.href).searchParams;
const invitedRoom = pageParams.get("room");
const canUseSaveKey = window.isSecureContext;
const initialStatus = canUseSaveKey ? status.textContent ?? ""
    : "Play a temporary chapter or join a friend. Use HTTPS or the host’s local URL to save a farm.";
/** `?solo=1` hosts the room in this tab even when a room server is reachable. */
const soloRequested = pageParams.get("solo") === "1";
const playShell = mountPlayShell(document.querySelector<HTMLElement>("main")!);
const viewControls = mountViewControls(farmSection);

let disposeIntro: (() => void) | undefined = mountIntroScene(introCanvas, introGuide, true);
performance.mark("fablefurrow:intro-ready");

function closeIntro() {
    introGuide.hidden = true;
    disposeIntro?.();
    disposeIntro = undefined;
}

let walkTarget: ValleyPosition | undefined;
const savedProfile = loadSavedProfile();
let roomActive = false;
let entry: FarmEntry | undefined;
let activeSession: Awaited<ReturnType<typeof connectFarmSession>> | undefined;
let soloRoom: LocalRoom | undefined;
const canSave = () => entry !== "replay";

function updateEntryButtons(homesteadError?: string) {
    const returning = canUseSaveKey && !invitedRoom && knowsHomestead(savedProfile);
    continueFarm.hidden = !returning || !picker.hidden;
    if (invitedRoom) announceStatus("You've been invited to a friend's farm.");
    else announceStatus(homesteadError ?? (returning ? "Choose Continue to open your homestead." : initialStatus));
    create.textContent = invitedRoom ? "Join farm" : returning ? "Continue" : canUseSaveKey ? "Create farm" : "Fresh chapter (temporary)";
    enterValley.textContent = invitedRoom ? "Choose your character to join →" : returning ? "Choose your look" : "Enter the Valley →";
}

const fieldCrowns = document.querySelector<HTMLOutputElement>("#field-crowns")!;
const wardrobeView = mountWardrobeView({
    root: document.body,
    pageParams,
    savedProfile,
    shouldSave: canSave,
    status: announceStatus,
    fieldCrownsEl: fieldCrowns,
    onQueueCloud: () => cloud.queue(),
    isRoomActive: () => roomActive,
});

let pushLootPopup: (text: string, tone: "wood" | "seed" | "charm" | "gold" | "forage") => void = () => {};

const hud = mountHudView({
    root: document.body,
    status: announceStatus,
    wardrobeView,
    onWalkTo: (tile) => { walkTarget = tile; },
    onLootPopup: (text, tone) => pushLootPopup(text, tone),
});

const { setScene, setMovePreview, pushPopup, prepareEntryTerrain, toggleGpuTerrain, toggleGpuSprites } = mountFarmScene(
    canvas,
    () => hud.harvestEl.click(),
    (tile) => { walkTarget = tile; },
    gpuCanvas,
    viewControls.reportTerrain,
    viewControls.reportSprites,
);
pushLootPopup = pushPopup;
viewControls.bindRenderers(toggleGpuTerrain, toggleGpuSprites);

const cloud = mountCloudSave({
    read: wardrobeView.readCloudData,
    restore(remote, hasHomestead, preserveLocalWorld, homesteadError) {
        wardrobeView.restoreCloudData(remote, hasHomestead, preserveLocalWorld);
        updateEntryButtons(homesteadError);
    },
    canRestore: () => canUseSaveKey && entry === undefined,
    canSync: () => canUseSaveKey && canSave(),
});
document.querySelector<HTMLElement>("#open-cloud")!.hidden = !canUseSaveKey;
updateEntryButtons();

soundToggle.onclick = () => {
    setSoundEnabled(!isSoundEnabled());
    soundToggle.setAttribute("aria-pressed", String(isSoundEnabled()));
    soundToggle.textContent = isSoundEnabled() ? "Sound: On" : "Sound: Off";
};

function showPickerScreen() {
    closeIntro();
    picker.hidden = false;
    continueFarm.hidden = true;
    farmSection.hidden = false;
    create.hidden = false;
    freshRoom.hidden = Boolean(invitedRoom) || !canUseSaveKey;
    toggleIntro.hidden = false;
    toggleIntro.textContent = "Valley guide";
    wardrobeView.paintPortraits();
    const prewarm = () => { void loadRoomRuntime().catch(() => {}); };
    if ("requestIdleCallback" in window) requestIdleCallback(prewarm);
    else setTimeout(prewarm, 120);
}

enterValley.onclick = () => {
    void playChime("fanfare");
    showPickerScreen();
    picker.querySelector<HTMLElement>("#picker-title")!.focus();
};

toggleIntro.onclick = () => {
    if (introGuide.hidden) {
        introGuide.hidden = false;
        disposeIntro = mountIntroScene(introCanvas, introGuide, false);
    } else {
        closeIntro();
    }
    toggleIntro.textContent = introGuide.hidden ? "Valley guide" : "Hide guide";
};

if (invitedRoom) inviteHome.hidden = false;

const isModalOpen = () => wardrobeView.isShopOpen() || hud.isModalOpen() || cloud.isOpen();
const canMove = () => roomActive && !isModalOpen();
const movementInput = mountMovementInput(canMove, () => { walkTarget = undefined; });

function showError(message: string) {
    announceStatus(message);
    entry = undefined;
    setEntryBusy(false);
}

function setEntryBusy(busy: boolean) {
    for (const button of [create, freshRoom, enterValley, continueFarm]) button.disabled = busy;
    picker.inert = joinForm.inert = busy;
}

type SessionEntry = Pick<Parameters<typeof connectFarmSession>[0], "code" | "creator" | "credential" | "entry" | "localRoom" | "handoff">;

async function openSession(target: SessionEntry, { appearance, style }: ReturnType<typeof loadLook>) {
    const session = await connectFarmSession({
        ...target,
        appearance,
        clothing: style,
        savedProfile,
        retroMode: () => viewControls.retro,
        prepareEntryTerrain,
        setScene,
        setMovePreview,
        onEnterRoom: (code, shared) => {
            closeIntro();
            picker.hidden = toggleIntro.hidden = create.hidden = continueFarm.hidden = freshRoom.hidden = true;
            farmSection.hidden = false;
            wardrobeView.closeShop();
            walkTarget = undefined;
            movementInput.clear();
            setMovePreview(undefined, "reset");
            playShell.enter();
            const newChapter = target.entry === "replay" ||
                (target.entry === "homestead" && !target.handoff && !knowsHomestead(savedProfile));
            hud.enterRoom(newChapter);
            showInvite(shared ? code : undefined);
            goOnline.hidden = shared;
            if (!shared) {
                goOnline.disabled = !target.localRoom?.credential;
                roomCode.textContent = target.entry === "replay" ? "This temporary chapter is solo. Continue your homestead to go online."
                    : goOnline.disabled ? "Playing solo. This browser could not remember an owner key." : "Playing solo on this device.";
                roomCode.hidden = false;
            }
            setText(saveStatus, target.entry === "replay" ? "Temporary chapter · Progress won’t be saved" : "Autosave is on");
            roomActive = true;
            void startAmbience();
        },
        onBindClient: hud.bindClient,
        hudContext: hud.context,
        onUpdateHud: hud.update,
        onSaveProfile: (saved) => {
            const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
            setText(saveStatus, saved ? `Saved on this device at ${time}` : "Couldn’t save progress to this browser");
        },
        onQueueCloud: () => cloud.queue(),
        canMove,
        movementInput,
        getWalkTarget: () => walkTarget,
        clearWalkTarget: () => { walkTarget = undefined; },
    });
    activeSession?.dispose();
    soloRoom = target.localRoom;
    session.activate();
    activeSession = session;
}

async function startRoom(mode: FarmEntry, withSavedLook = false, code = invitedRoom ?? undefined) {
    if (entry !== undefined) return;
    if (!withSavedLook && mode !== "replay" && wardrobeView.hasUnownedInStyle() && !wardrobeView.buyMissingItems()) {
        announceStatus("Some selected boutique items exceed your Crowns purse. Buy or swap them first.");
        return;
    }
    entry = mode;
    setEntryBusy(true);
    const look = withSavedLook ? loadLook() : wardrobeView.getSelection();
    performance.mark("fablefurrow:join-start");
    announceStatus("Joining the farm…");
    // Bake the equipped look while the room connects, without delaying entry.
    if (!viewControls.retro) warmAvatarFacings(look.appearance, look.style, 0);
    let localRoom: LocalRoom | undefined;
    try {
        const credential = mode === "homestead" ? accountKey(true) : undefined;
        let reservation: Awaited<ReturnType<typeof reserveFarmRoom>> | undefined;
        if (!code && !soloRequested) {
            try {
                [reservation] = await Promise.all([reserveFarmRoom(), loadRoomRuntime()]);
            } catch {
                // Without a room server, keep playing on this device; only an invite needs the server.
            }
        }
        if (!code && !reservation) {
            if (!canUseSaveKey) throw new RoomError("Could not start a temporary chapter. Check that the LAN host is running.");
            localRoom = await openLocalRoom(credential);
        }
        await openSession({ code: localRoom?.code ?? reservation?.code ?? code!, creator: reservation?.creator,
            credential, localRoom, entry: mode }, look);
    } catch (error) {
        localRoom?.dispose();
        showError(error instanceof RoomError ? error.message : "Could not open your farm. Please try again.");
    }
}

async function openToFriends() {
    const local = soloRoom;
    if (!local?.credential || goOnline.disabled) return;
    goOnline.disabled = true;
    announceStatus("Opening your farm to friends…");
    try {
        const reservation = await reserveFarmRoom();
        roomActive = false;
        farmSection.inert = true;
        const checkpoint = local.pause();
        const look = activeSession?.save() ?? loadLook();
        performance.mark("fablefurrow:join-start");
        await openSession({ ...reservation, credential: local.credential, entry: "homestead", handoff: { checkpoint } }, look);
    } catch (error) {
        local.resume();
        roomActive = true;
        announceStatus(`Still playing solo. ${error instanceof RoomError ? error.message : "Could not open your farm. Please try again."}`);
        return;
    } finally {
        farmSection.inert = false;
        goOnline.disabled = false;
        if (soloRoom) goOnline.focus();
    }
    const url = new URL(location.href);
    url.searchParams.delete("solo");
    history.replaceState(history.state, "", url);
    announceStatus("Your farm is online. Share the room code in Menu.");
    copyInvite.focus();
}

goOnline.onclick = () => void openToFriends();
joinForm.onsubmit = (event) => {
    event.preventDefault();
    const code = joinInput.value.trim().toUpperCase();
    if (code) void startRoom("invite", Boolean(picker.hidden), code);
    else announceStatus("Enter a room code to join a friend.");
};

continueFarm.onclick = () => void startRoom("homestead", true);
create.onclick = () => void startRoom(invitedRoom ? "invite" : canUseSaveKey ? "homestead" : "replay");
freshRoom.onclick = () => void startRoom("replay");

const shortcuts = mountKeyboardShortcuts({
    root: document.querySelector<HTMLElement>("main")!,
    status: announceStatus,
    isRoomActive: () => roomActive,
    isModalOpen,
    shouldSave: canSave,
    awardCrowns: (amount, reason) => wardrobeView.awardCrowns(amount, reason),
});
mountTouchControls(farmSection, movementInput, shortcuts.interact);
