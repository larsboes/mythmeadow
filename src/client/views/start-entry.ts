import type { FarmEntry } from "../net/progress";
import { knowsHomestead, type SavedProfile } from "../storage/profile";
import type { CloudHomestead } from "./cloud-view";

const damagedSaveNote = "Your farm save can’t be opened. Ask the host to restore it.";

/** Keep the startup buttons in sync with the browser profile and the server's checkpoint check. */
export function mountStartEntry(options: {
    root: HTMLElement;
    profile: SavedProfile;
    canUseSaveKey: boolean;
    invitedRoom: string | null;
    status: (text: string) => void;
    initialStatus: string;
    canUpdate: () => boolean;
}) {
    const { root, canUseSaveKey, invitedRoom } = options;
    const create = root.querySelector<HTMLButtonElement>("#create")!;
    const freshRoom = root.querySelector<HTMLButtonElement>("#fresh-room")!;
    const picker = root.querySelector<HTMLElement>("#picker")!;
    const continueFarm = root.querySelector<HTMLButtonElement>("#continue-farm")!;
    const enterValley = root.querySelector<HTMLButtonElement>("#enter-valley")!;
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
        enterValley.textContent = invitedRoom ? "Choose your character to join →" : canContinue ? "Choose your look" : "Enter the Valley →";
        if (announce) options.status(invitedRoom ? "You've been invited to a friend's farm." : homestead === "damaged"
            ? damagedSaveNote : canContinue ? "Choose Continue to open your homestead." : options.initialStatus);
    }

    function setHomestead(state: CloudHomestead | undefined) {
        homestead = state;
        if (options.canUpdate()) update();
    }

    return {
        update, returning, mode, setHomestead,
        async check(result: Promise<CloudHomestead | undefined>) {
            homestead = "checking";
            update();
            const state = await result;
            // An explicit Cloud Restore may have selected an account since the startup request.
            if (homestead === "checking") setHomestead(state);
        },
    };
}
