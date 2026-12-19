import { createFarmSessionLifecycle } from "./farm-session";
import { mountPlayInput } from "./play-input";
import { mountFarmScene } from "./world3d/mount";
import { loadSavedProfile } from "./storage/profile";
import { statusText } from "./ui/status";
import { validCohostGrant } from "../domain/cloud-save";
import { accountKey, mountCloudSave } from "./views/cloud-view";
import { cohostParam, mountCohosts } from "./views/cohost-view";
import { mountHudView } from "./views/hud-view";
import { mountPlayShell } from "./views/play-shell";
import { mountStartEntry } from "./views/start-entry";
import { mountWardrobeView } from "./views/wardrobe-view";

const page = document.body;
const root = page.querySelector<HTMLElement>("main")!;
const status = root.querySelector<HTMLParagraphElement>("#status")!;
const announceStatus = statusText(status);
const farmSection = root.querySelector<HTMLElement>("#farm-section")!;
const sceneHost = farmSection.querySelector<HTMLElement>(".farm-render")!;
const pageParams = new URL(location.href).searchParams;
const invitedRoom = pageParams.get("room");
const canUseSaveKey = window.isSecureContext;
/** A co-host invite link reopens its owner's homestead with the grant instead of this browser's own key. */
const cohostGrant = ((grant) => validCohostGrant(grant) ? grant : undefined)(pageParams.get(cohostParam));
/** `?solo=1` hosts the room in this tab even when a room server is reachable. A co-host grant needs the server. */
const soloRequested = pageParams.get("solo") === "1" && !cohostGrant;
const playShell = mountPlayShell(root, farmSection);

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

/** The game has no world without hardware WebGPU. Replace the game with the screen that names supported browsers. */
function showWorldUnavailable() {
    const notice = page.querySelector<HTMLElement>("#world-unavailable")!;
    if (!notice.hidden) return;
    root.hidden = true;
    notice.hidden = false;
    notice.querySelector<HTMLElement>("#world-insecure")!.hidden = window.isSecureContext;
    notice.querySelector<HTMLElement>("h1")!.focus();
}

const scene = mountFarmScene(
    sceneHost,
    () => hud.harvestEl.click(),
    (tile) => input.walkTo(tile),
    showWorldUnavailable,
);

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
