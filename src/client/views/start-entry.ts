import { playChime } from "../audio";
import type { FarmEntry } from "../net/progress";
import { loadRoomRuntime } from "../net/room";
import { knowsHomestead, type SavedProfile } from "../storage/profile";
import type { CloudHomestead } from "./cloud-view";
import { mountIntroScene } from "./intro-view";

const damagedSaveNote = "Your farm save can’t be opened. Ask the host to restore it.";

/** Drive the welcome screen, character picker, and buttons for entering a farm. */
export function mountStartEntry(options: {
    root: HTMLElement;
    farmSection: HTMLElement;
    profile: SavedProfile;
    canUseSaveKey: boolean;
    invitedRoom: string | null;
    skipIntro?: boolean;
    status: (text: string) => void;
    initialStatus: string;
    canUpdate: () => boolean;
    paintPortraits: () => void;
    onStart: (mode: FarmEntry, withSavedLook?: boolean, code?: string) => void;
}) {
    const { root, farmSection, canUseSaveKey, invitedRoom } = options;
    const create = root.querySelector<HTMLButtonElement>("#create")!;
    const freshRoom = root.querySelector<HTMLButtonElement>("#fresh-room")!;
    const picker = root.querySelector<HTMLElement>("#picker")!;
    const continueFarm = root.querySelector<HTMLButtonElement>("#continue-farm")!;
    const enterValley = root.querySelector<HTMLButtonElement>("#enter-valley")!;
    const toggleIntro = root.querySelector<HTMLButtonElement>("#toggle-intro")!;
    const introGuide = root.querySelector<HTMLElement>("#intro-guide")!;
    const introCanvas = root.querySelector<HTMLCanvasElement>("#intro-canvas")!;
    const joinForm = root.querySelector<HTMLFormElement>("#join-code")!;
    const joinInput = joinForm.querySelector<HTMLInputElement>("#room-code-input")!;
    const initialStatus = canUseSaveKey ? options.initialStatus
        : "Play a temporary chapter or join a friend. Use HTTPS or the host’s local URL to save a farm.";

    let disposeIntro: (() => void) | undefined = options.skipIntro ? undefined : mountIntroScene(introCanvas, introGuide, true);
    performance.mark("mythmeadow:intro-ready");
    let homestead: CloudHomestead | "checking" | undefined;
    const returning = () => canUseSaveKey && !invitedRoom && homestead !== "damaged" && homestead !== "checking"
        && (homestead === "ready" || knowsHomestead(options.profile));
    const mode = (): FarmEntry => invitedRoom ? "invite" : !canUseSaveKey || homestead === "damaged" ? "replay" : "homestead";

    function update(announce = true) {
        const canContinue = returning();
        continueFarm.hidden = !canContinue || !picker.hidden;
        create.hidden = picker.hidden || homestead === "checking";
        freshRoom.hidden = picker.hidden || mode() !== "homestead";
        create.textContent = invitedRoom ? "Join farm" : canContinue ? "Continue" : mode() === "replay"
            ? freshRoom.textContent : "Create farm";
        enterValley.querySelector("span")!.textContent = invitedRoom ? "Choose your character to join →" : canContinue ? "Open wardrobe" : "Enter the Valley →";
        enterValley.querySelector("small")!.hidden = canContinue;
        if (announce) options.status(invitedRoom ? "You've been invited to a friend's farm." : homestead === "damaged"
            ? damagedSaveNote : canContinue ? "Choose Continue to open your homestead." : initialStatus);
    }

    function setHomestead(state: CloudHomestead | undefined) {
        homestead = state;
        if (options.canUpdate()) update();
    }

    function closeIntro() {
        introGuide.hidden = true;
        disposeIntro?.();
        disposeIntro = undefined;
    }

    function openPicker(focusTitle = true) {
        closeIntro();
        picker.hidden = false;
        update(false);
        toggleIntro.hidden = false;
        toggleIntro.textContent = "Valley guide";
        options.paintPortraits();
        const prewarm = () => { void loadRoomRuntime().catch(() => {}); };
        if ("requestIdleCallback" in window) requestIdleCallback(prewarm);
        else setTimeout(prewarm, 120);
        if (focusTitle) picker.querySelector<HTMLElement>("#picker-title")!.focus();
    }

    enterValley.onclick = () => {
        void playChime("fanfare");
        openPicker(true);
    };

    toggleIntro.onclick = () => {
        if (introGuide.hidden) {
            picker.hidden = true;
            update(false);
            introGuide.hidden = false;
            disposeIntro = mountIntroScene(introCanvas, introGuide, false);
        } else {
            openPicker();
        }
        toggleIntro.textContent = introGuide.hidden ? "Valley guide" : "Hide guide";
    };

    if (invitedRoom) root.querySelector<HTMLAnchorElement>("#invite-home")!.hidden = false;

    joinForm.onsubmit = (event) => {
        event.preventDefault();
        const code = joinInput.value.trim().toUpperCase();
        if (code) options.onStart("invite", Boolean(picker.hidden), code);
        else options.status("Enter a room code to join a friend.");
    };
    continueFarm.onclick = () => options.onStart("homestead", true);
    create.onclick = () => options.onStart(mode());
    freshRoom.onclick = () => options.onStart("replay");

    return {
        update, setHomestead, openPicker,
        startsNewChapter({ entry, handoff }: { entry: FarmEntry; handoff: boolean }) {
            return entry === "replay" || (entry === "homestead" && !handoff && !returning());
        },
        setBusy(busy: boolean) {
            for (const button of [create, freshRoom, enterValley, continueFarm]) button.disabled = busy;
            picker.inert = joinForm.inert = busy;
        },
        showFarm() {
            closeIntro();
            picker.hidden = toggleIntro.hidden = create.hidden = continueFarm.hidden = freshRoom.hidden = true;
            farmSection.hidden = false;
        },
        async check(result: Promise<CloudHomestead | undefined>) {
            homestead = "checking";
            update();
            const state = await result;
            // An explicit Cloud Restore may have selected an account since the startup request.
            if (homestead === "checking") setHomestead(state);
        },
    };
}
