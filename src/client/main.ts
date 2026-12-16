import { createFarmSessionLifecycle } from "./farm-session";
import { mountPlayInput } from "./play-input";
import { mountFarmScene } from "./render/scene/mount";
import { loadSavedProfile } from "./storage/profile";
import { statusText } from "./ui/status";
import { validCohostGrant } from "../domain/cloud-save";
import { accountKey, mountCloudSave } from "./views/cloud-view";
import { cohostParam, mountCohosts } from "./views/cohost-view";
import { mountHudView } from "./views/hud-view";
import { mountPlayShell } from "./views/play-shell";
import { mountStartEntry } from "./views/start-entry";
import { mountViewControls } from "./views/view-mode";
import { mountWardrobeView } from "./views/wardrobe-view";

const page = document.body;
const root = page.querySelector<HTMLElement>("main")!;
const status = root.querySelector<HTMLParagraphElement>("#status")!;
const announceStatus = statusText(status);
const farmSection = root.querySelector<HTMLElement>("#farm-section")!;
const canvas = farmSection.querySelector<HTMLCanvasElement>("#farm-scene")!;
const gpuCanvas = farmSection.querySelector<HTMLCanvasElement>("#farm-terrain")!;
const pageParams = new URL(location.href).searchParams;
const invitedRoom = pageParams.get("room");
const canUseSaveKey = window.isSecureContext;
/** A co-host invite link reopens its owner's homestead with the grant instead of this browser's own key. */
const cohostGrant = ((grant) => validCohostGrant(grant) ? grant : undefined)(pageParams.get(cohostParam));
/** `?solo=1` hosts the room in this tab even when a room server is reachable. A co-host grant needs the server. */
const soloRequested = pageParams.get("solo") === "1" && !cohostGrant;
const playShell = mountPlayShell(root, farmSection);
const viewControls = mountViewControls(farmSection);

const savedProfile = loadSavedProfile();
const canSave = (): boolean => sessions.canSave();
const isRoomActive = (): boolean => sessions.active;

const skipIntro = Boolean(import.meta.env.DEV) && pageParams.get("intro") !== "1";

const startEntry = mountStartEntry({
    root, farmSection, profile: savedProfile, canUseSaveKey, invitedRoom, skipIntro,
    status: announceStatus, initialStatus: status.textContent ?? "", canUpdate: () => !sessions.hasEntry,
    paintPortraits: () => wardrobeView.paintPortraits(),
    onStart: (mode, withSavedLook, code) => void sessions.start(mode, withSavedLook, code),
});

const fieldCrowns = farmSection.querySelector<HTMLOutputElement>("#field-crowns")!;
const wardrobeView = mountWardrobeView({
    root: page,
    pageParams,
    savedProfile,
    shouldSave: canSave,
    status: announceStatus,
    fieldCrownsEl: fieldCrowns,
    onQueueCloud: () => cloud.queue(),
    isRoomActive,
});

const hud = mountHudView({
    root: page,
    status: announceStatus,
    wardrobeView,
    onWalkTo: (tile) => input.walkTo(tile),
    onLootPopup: (text, tone) => scene.pushPopup(text, tone),
});

const scene = mountFarmScene(
    canvas,
    () => hud.harvestEl.click(),
    (tile) => input.walkTo(tile),
    gpuCanvas,
    viewControls.reportTerrain,
    viewControls.reportSprites,
    viewControls.reportWorld3d,
);
viewControls.bindRenderers(scene.toggleGpuTerrain, scene.toggleGpuSprites);

const cloud = mountCloudSave({
    root: page,
    read: wardrobeView.readCloudData,
    restore(remote, homestead, preserveLocalWorld) {
        wardrobeView.restoreCloudData(remote, homestead === "ready", preserveLocalWorld);
        startEntry.setHomestead(homestead);
    },
    canRestore: () => canUseSaveKey && !sessions.hasEntry,
    canSync: () => canUseSaveKey && canSave(),
    onOpen: () => cohosts.open(),
    onClose: () => cohosts.close(),
});
const cohosts = mountCohosts(page, () => canUseSaveKey && !cohostGrant);
root.querySelector<HTMLElement>("#open-cloud")!.hidden = !canUseSaveKey;

const input = mountPlayInput({
    root,
    status: announceStatus,
    isRoomActive,
    shouldSave: canSave,
    awardCrowns: wardrobeView.awardCrowns,
}, farmSection);

const sessions = createFarmSessionLifecycle({
    invitedRoom, soloRequested, canUseSaveKey,
    requiresServer: Boolean(cohostGrant),
    createCredential: () => cohostGrant ?? accountKey(true),
    status: announceStatus,
    startEntry,
    wardrobeView,
    handoff: playShell.handoff,
    connection: {
        savedProfile,
        retroMode: () => viewControls.retro,
        prepareEntryTerrain: scene.prepareEntryTerrain,
        setScene: scene.setScene,
        setMovePreview: scene.setMovePreview,
        onBindClient: hud.bindClient,
        hudContext: hud.context,
        onUpdateHud: hud.update,
        onSaveProfile: playShell.reportSave,
        onQueueCloud: cloud.queue,
        ...input.sessionInput,
    },
    onEnterRoom(room) {
        startEntry.showFarm();
        wardrobeView.closeShop();
        input.reset();
        scene.setMovePreview(undefined, "reset");
        playShell.enter();
        hud.enterRoom(startEntry.startsNewChapter(room));
        playShell.showRoom(room);
    },
});
playShell.handoff.bind(() => void sessions.openToFriends());
if (skipIntro) startEntry.openPicker(false);

const startupKey = canUseSaveKey && !invitedRoom && !soloRequested && !cohostGrant ? accountKey() : undefined;
// The room checks a co-host grant when it opens; a revoked grant is refused there with a message.
if (cohostGrant && canUseSaveKey && !invitedRoom) startEntry.setHomestead("ready");
else if (startupKey) void startEntry.check(cloud.checkHomestead(startupKey));
else startEntry.update();
