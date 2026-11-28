import type { ValleyPosition } from "../domain/valley-map";
import { isSoundEnabled, playChime, setSoundEnabled, startAmbience } from "./audio";
import type { FarmEntry } from "./net/progress";
import { loadRoomRuntime, mountMovementInput } from "./net/room";
import { openLocalRoom, type LocalRoom } from "./net/local-room";
import { connectFarmSession, roomCredential } from "./net/session";
import { warmAvatarFacings } from "./render/avatar/avatar-sprites";
import { mountFarmScene } from "./render/scene/mount";
import { knowsHomestead, loadLook, loadSavedProfile } from "./storage/profile";
import { setText } from "./ui/dom";
import { mountKeyboardShortcuts } from "./shortcuts";
import { mountCloudSave } from "./views/cloud-view";
import { mountHudView } from "./views/hud-view";
import { mountIntroScene } from "./views/intro-view";
import { mountPlayShell } from "./views/play-shell";
import { mountTouchControls } from "./views/touch-controls";
import { mountViewControls } from "./views/view-mode";
import { mountWardrobeView } from "./views/wardrobe-view";

const status = document.querySelector<HTMLParagraphElement>("#status")!;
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
const pageParams = new URL(location.href).searchParams;
const invitedRoom = pageParams.get("room");
/** `?solo=1` hosts the room in this tab even when a room server is reachable. */
const soloRequested = pageParams.get("solo") === "1";
const playShell = mountPlayShell(document.querySelector<HTMLElement>("main")!);
const viewControls = mountViewControls(farmSection);

const stopIntro = mountIntroScene(introCanvas, introGuide);
performance.mark("fablefurrow:intro-ready");

let walkTarget: ValleyPosition | undefined;
const savedProfile = loadSavedProfile();
let roomActive = false;
let entry: FarmEntry | undefined;
const canSave = () => entry !== "replay";

function updateEntryButtons() {
    const returning = !invitedRoom && knowsHomestead(savedProfile);
    continueFarm.hidden = !returning || !picker.hidden;
    if (returning) setText(status, "Your homestead is ready to continue.");
    create.textContent = invitedRoom ? "Join farm" : returning ? "Continue" : "Create farm";
    enterValley.textContent = invitedRoom ? "Choose your character to join →" : returning ? "Choose your look" : "Enter the Valley →";
}

const fieldCrowns = document.querySelector<HTMLOutputElement>("#field-crowns")!;
const wardrobeView = mountWardrobeView({
    root: document.body,
    pageParams,
    savedProfile,
    shouldSave: canSave,
    statusEl: status,
    fieldCrownsEl: fieldCrowns,
    onQueueCloud: () => cloud.queue(),
    isRoomActive: () => roomActive,
});

let pushLootPopup: (text: string, tone: "wood" | "seed" | "charm" | "gold" | "forage") => void = () => {};

const hud = mountHudView({
    root: document.body,
    statusEl: status,
    wardrobeView,
    onWalkTo: (tile) => { walkTarget = tile; },
    onLootPopup: (text, tone) => pushLootPopup(text, tone),
});

const { setScene, setMovePreview, pushPopup, reducedReady, toggleGpuTerrain, toggleGpuSprites } = mountFarmScene(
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
    restore(remote, hasHomestead, preserveLocalWorld) {
        wardrobeView.restoreCloudData(remote, hasHomestead, preserveLocalWorld);
        updateEntryButtons();
    },
    canRestore: () => entry === undefined,
    canSync: canSave,
});
updateEntryButtons();

soundToggle.onclick = () => {
    setSoundEnabled(!isSoundEnabled());
    soundToggle.setAttribute("aria-pressed", String(isSoundEnabled()));
    soundToggle.textContent = isSoundEnabled() ? "Sound: On" : "Sound: Off";
};

function showPickerScreen() {
    introGuide.hidden = true;
    picker.hidden = false;
    continueFarm.hidden = true;
    farmSection.hidden = false;
    create.hidden = false;
    freshRoom.hidden = Boolean(invitedRoom);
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
};

toggleIntro.onclick = () => {
    const showingIntro = !introGuide.hidden;
    introGuide.hidden = showingIntro;
    toggleIntro.textContent = showingIntro ? "Valley guide" : "Hide guide";
};

if (invitedRoom) {
    status.textContent = "You've been invited to a friend's farm.";
    inviteHome.hidden = false;
}

const isModalOpen = () => wardrobeView.isShopOpen() || hud.isModalOpen() || cloud.isOpen();
const canMove = () => roomActive && !isModalOpen();
const movementInput = mountMovementInput(canMove, () => { walkTarget = undefined; });

function showError(message: string) {
    status.textContent = message;
    entry = undefined;
    setEntryBusy(false);
}

function setEntryBusy(busy: boolean) {
    for (const button of [create, freshRoom, enterValley, continueFarm]) button.disabled = busy;
    picker.inert = busy;
}

async function startRoom(mode: FarmEntry, withSavedLook = false) {
    if (entry !== undefined) return;
    if (!withSavedLook && mode !== "replay" && wardrobeView.hasUnownedInStyle() && !wardrobeView.buyMissingItems()) {
        status.textContent = "Some selected boutique items exceed your Crowns purse. Buy or swap them first.";
        return;
    }
    entry = mode;
    setEntryBusy(true);
    const { appearance, style: clothing } = withSavedLook ? loadLook() : wardrobeView.getSelection();
    performance.mark("fablefurrow:join-start");
    // Bake the equipped look while the room connects, without delaying entry.
    if (!viewControls.retro) warmAvatarFacings(appearance, clothing, 0);
    try {
        let code = invitedRoom;
        let creator: string | undefined;
        let localRoom: LocalRoom | undefined;
        if (!code && soloRequested) localRoom = await openLocalRoom(roomCredential(mode));
        else if (!code) {
            try {
                const [response] = await Promise.all([fetch("/rooms", { method: "POST" }), loadRoomRuntime()]);
                if (!response.ok) throw new Error("Could not reserve a room.");
                const data = await response.json();
                code = data.code;
                creator = data.creator;
            } catch {
                // Without a room server, keep playing on this device; only an invite needs the server.
                localRoom = await openLocalRoom(roomCredential(mode));
            }
        }
        // Warm the valley in the intro/picker and while reserving the room. A saved or invited
        // player may start in any district, so don't enter the live scene with a hole in its base tier.
        await reducedReady;
        await connectFarmSession({
            code: localRoom?.code ?? code!,
            localRoom,
            appearance,
            clothing,
            creator,
            entry: mode,
            savedProfile,
            retroMode: () => viewControls.retro,
            setScene,
            setMovePreview,
            onEnterRoom: (roomCode, shared) => {
                stopIntro();
                picker.hidden = true;
                farmSection.hidden = false;
                introGuide.hidden = true;
                toggleIntro.hidden = true;
                create.hidden = true;
                continueFarm.hidden = true;
                freshRoom.hidden = true;
                wardrobeView.closeShop();
                movementInput.clear();
                playShell.enter();
                hud.enterRoom(roomCode, shared);
                setText(saveStatus, mode === "replay" ? "Temporary chapter · Progress won’t be saved" : "Autosave is on");
                void startAmbience();
            },
            onBindClient: (getClient) => hud.bindClient(getClient),
            hudContext: hud.context,
            onUpdateHud: (snapshot, client, walkFeedback) => hud.update(snapshot, client, walkFeedback),
            onSaveProfile: (saved) => {
                const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
                setText(saveStatus, saved ? `Saved on this device at ${time}` : "Couldn’t save progress to this browser");
            },
            onQueueCloud: () => cloud.queue(),
            onRoomActive: (active) => { roomActive = active; },
            onStatus: (text) => { status.textContent = text; },
            canMove,
            movementInput,
            getWalkTarget: () => walkTarget,
            clearWalkTarget: () => { walkTarget = undefined; },
        });
    } catch {
        showError(invitedRoom ? "Could not join that farm. Please try again." : "Could not open your farm. Please try again.");
    }
}

continueFarm.onclick = () => void startRoom("homestead", true);
create.onclick = () => void startRoom(invitedRoom ? "invite" : "homestead");
freshRoom.onclick = () => void startRoom("replay");

const shortcuts = mountKeyboardShortcuts({
    root: document.querySelector<HTMLElement>("main")!,
    statusEl: status,
    isRoomActive: () => roomActive,
    isModalOpen,
    shouldSave: canSave,
    awardCrowns: (amount, reason) => wardrobeView.awardCrowns(amount, reason),
});
mountTouchControls(farmSection, movementInput, shortcuts.interact);
