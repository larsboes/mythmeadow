import type { ValleyPosition } from "../domain/valley-map";
import { createFarmSessionLifecycle } from "./farm-session";
import { mountMovementInput } from "./net/room";
import { mountFarmScene } from "./render/scene/mount";
import { loadSavedProfile } from "./storage/profile";
import { isDialogOpen } from "./ui/modal";
import { statusText } from "./ui/status";
import { mountKeyboardShortcuts } from "./shortcuts";
import { accountKey, mountCloudSave } from "./views/cloud-view";
import { mountHudView } from "./views/hud-view";
import { mountPlayShell } from "./views/play-shell";
import { mountStartEntry } from "./views/start-entry";
import { mountTouchControls } from "./views/touch-controls";
import { mountViewControls } from "./views/view-mode";
import { mountWardrobeView } from "./views/wardrobe-view";

const root = document.querySelector<HTMLElement>("main")!;
const status = root.querySelector<HTMLParagraphElement>("#status")!;
const announceStatus = statusText(status);
const farmSection = root.querySelector<HTMLElement>("#farm-section")!;
const canvas = farmSection.querySelector<HTMLCanvasElement>("#farm-scene")!;
const gpuCanvas = farmSection.querySelector<HTMLCanvasElement>("#farm-terrain")!;
const pageParams = new URL(location.href).searchParams;
const invitedRoom = pageParams.get("room");
const canUseSaveKey = window.isSecureContext;
/** `?solo=1` hosts the room in this tab even when a room server is reachable. */
const soloRequested = pageParams.get("solo") === "1";
const playShell = mountPlayShell(root, farmSection);
const viewControls = mountViewControls(farmSection);

let walkTarget: ValleyPosition | undefined;
const savedProfile = loadSavedProfile();
const canSave = (): boolean => sessions.canSave();
const isRoomActive = (): boolean => sessions.active;

const startEntry = mountStartEntry({
    root, farmSection, profile: savedProfile, canUseSaveKey, invitedRoom,
    status: announceStatus, initialStatus: status.textContent ?? "", canUpdate: () => !sessions.hasEntry,
    paintPortraits: () => wardrobeView.paintPortraits(),
    onStart: (mode, withSavedLook, code) => void sessions.start(mode, withSavedLook, code),
});

const fieldCrowns = farmSection.querySelector<HTMLOutputElement>("#field-crowns")!;
const wardrobeView = mountWardrobeView({
    root: document.body,
    pageParams,
    savedProfile,
    shouldSave: canSave,
    status: announceStatus,
    fieldCrownsEl: fieldCrowns,
    onQueueCloud: () => cloud.queue(),
    isRoomActive,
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
    root: document.body,
    read: wardrobeView.readCloudData,
    restore(remote, homestead, preserveLocalWorld) {
        wardrobeView.restoreCloudData(remote, homestead === "ready", preserveLocalWorld);
        startEntry.setHomestead(homestead);
    },
    canRestore: () => canUseSaveKey && !sessions.hasEntry,
    canSync: () => canUseSaveKey && canSave(),
});
root.querySelector<HTMLElement>("#open-cloud")!.hidden = !canUseSaveKey;
const startupKey = canUseSaveKey && !invitedRoom && !soloRequested ? accountKey() : undefined;
if (startupKey) void startEntry.check(cloud.checkHomestead(startupKey));
else startEntry.update();

const canMove = () => isRoomActive() && !isDialogOpen(root.ownerDocument);
const movementInput = mountMovementInput(canMove, () => { walkTarget = undefined; });

const sessions = createFarmSessionLifecycle({
    invitedRoom, soloRequested, canUseSaveKey,
    createCredential: () => accountKey(true),
    status: announceStatus,
    startEntry,
    wardrobeView,
    handoff: playShell.handoff,
    connection: {
        savedProfile,
        retroMode: () => viewControls.retro,
        prepareEntryTerrain,
        setScene,
        setMovePreview,
        onBindClient: hud.bindClient,
        hudContext: hud.context,
        onUpdateHud: hud.update,
        onSaveProfile: playShell.reportSave,
        onQueueCloud: cloud.queue,
        canMove,
        movementInput,
        getWalkTarget: () => walkTarget,
        clearWalkTarget: () => { walkTarget = undefined; },
    },
    onEnterRoom(room) {
        startEntry.showFarm();
        wardrobeView.closeShop();
        walkTarget = undefined;
        movementInput.clear();
        setMovePreview(undefined, "reset");
        playShell.enter();
        const newChapter = room.entry === "replay" ||
            (room.entry === "homestead" && !room.handoff && !startEntry.returning());
        hud.enterRoom(newChapter);
        playShell.showRoom(room);
    },
});
playShell.handoff.bind(() => void sessions.openToFriends());

const shortcuts = mountKeyboardShortcuts({
    root,
    status: announceStatus,
    isRoomActive,
    shouldSave: canSave,
    awardCrowns: (amount, reason) => wardrobeView.awardCrowns(amount, reason),
});
mountTouchControls(farmSection, movementInput, shortcuts.interact);
