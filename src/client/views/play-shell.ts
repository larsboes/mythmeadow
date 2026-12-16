import { isSoundEnabled, setSoundEnabled } from "../audio";
import type { FarmEntry } from "../net/progress";
import { setDisclosureOpen } from "../ui/disclosure";
import { motion } from "../motion";
import { setPressed, setText } from "../ui/dom";
import { isDialogOpen } from "../ui/modal";
import { mountInviteButton } from "./invite-button";

const openHudPanel = "details[name='farm-hud'][open]";

/** Own the play layout, its disclosures, and the room controls in Menu. */
export function mountPlayShell(root: HTMLElement, farmSection: HTMLElement) {
    const menu = farmSection.querySelector<HTMLDetailsElement>("#game-menu")!;
    const tools = farmSection.querySelector<HTMLDetailsElement>("#tools-panel")!;
    const settings = farmSection.querySelector<HTMLElement>("#game-settings")!;
    for (const section of menu.querySelectorAll("details")) {
        section.addEventListener("toggle", () => {
            if (section.open) section.scrollIntoView({ block: "nearest" });
        });
    }
    const goOnline = farmSection.querySelector<HTMLButtonElement>("#go-online")!;
    const copyInvite = farmSection.querySelector<HTMLButtonElement>("#copy")!;
    const roomCode = farmSection.querySelector<HTMLElement>("#room-code")!;
    const saveStatus = farmSection.querySelector<HTMLElement>("#save-status")!;
    const showInvite = mountInviteButton(copyInvite, roomCode);
    const soundToggle = root.querySelector<HTMLButtonElement>("#sound-toggle")!;
    const doc = root.ownerDocument;
    const entrySettings = root.querySelector<HTMLDetailsElement>("#entry-settings")!;
    const reduce = root.querySelector<HTMLButtonElement>("#motion-toggle")!;
    const note = root.querySelector<HTMLElement>("#motion-note")!;
    function syncMotion() {
        root.classList.toggle("calm", motion.matches);
        setPressed(reduce, motion.manual);
        setText(reduce, motion.manual ? "Motion: Reduced" : "Motion: System");
        setText(note, motion.matches ? "Reduced motion is active for the film, mirror and farm."
            : "Select reduced motion to pause the film and limit camera movement.");
    }
    motion.addEventListener("change", syncMotion);
    reduce.onclick = () => motion.toggle();
    syncMotion();

    const showSound = () => {
        soundToggle.setAttribute("aria-pressed", String(isSoundEnabled()));
        soundToggle.textContent = isSoundEnabled() ? "Sound: On" : "Sound: Off";
    };
    showSound();
    soundToggle.onclick = () => {
        setSoundEnabled(!isSoundEnabled());
        showSound();
    };

    root.addEventListener("click", (event) => {
        if (!(event.target instanceof Node)) return;
        if (entrySettings.open && !entrySettings.contains(event.target)) entrySettings.open = false;
        for (const panel of root.querySelectorAll<HTMLDetailsElement>(openHudPanel)) {
            if (!panel.contains(event.target)) setDisclosureOpen(panel, false, { focusSummary: false });
        }
    });
    doc.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || event.defaultPrevented || isDialogOpen(doc)) return;
        const panel = entrySettings.open ? entrySettings : root.querySelector<HTMLDetailsElement>(openHudPanel);
        if (!panel) return;
        event.preventDefault();
        setDisclosureOpen(panel, false);
    });

    return {
        enter() {
            root.classList.add("playing");
            settings.prepend(...root.querySelectorAll("[data-play-setting]"));
            entrySettings.open = false;
            menu.hidden = tools.hidden = false;
        },
        showRoom({ code, shared, entry, canGoOnline }: { code: string; shared: boolean; entry: FarmEntry; canGoOnline: boolean }) {
            showInvite(shared ? code : undefined);
            goOnline.hidden = shared;
            if (!shared) {
                goOnline.disabled = !canGoOnline;
                roomCode.textContent = entry === "replay" ? "This temporary chapter is solo. Continue your homestead to go online."
                    : goOnline.disabled ? "Playing solo. This browser could not remember an owner key." : "Playing solo on this device.";
                roomCode.hidden = false;
            }
            setText(saveStatus, entry === "replay" ? "Temporary chapter · Progress won’t be saved" : "Autosave is on");
        },
        reportSave(saved: boolean) {
            const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
            setText(saveStatus, saved ? `Saved on this device at ${time}` : "Couldn’t save progress to this browser");
        },
        handoff: {
            bind(open: () => void) { goOnline.onclick = open; },
            begin() {
                if (goOnline.disabled) return false;
                goOnline.disabled = true;
                return true;
            },
            pause() { farmSection.inert = true; },
            finish(stillSolo: boolean) {
                farmSection.inert = false;
                goOnline.disabled = false;
                if (stillSolo) goOnline.focus();
            },
            focusInvite() { copyInvite.focus(); },
        },
    };
}
