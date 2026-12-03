import { createEasterEggTracker, EASTER_LANTERN_CROWNS } from "../domain/easter-eggs";
import { playChime } from "./audio";
import { readStorage, writeStorage } from "./storage/local";

const KONAMI_CLAIMED_KEY = "fablefurrow:easter-konami";

function isEditableTarget(target: EventTarget | null) {
    return target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable);
}

function isInteractiveFocused(target: EventTarget | null) {
    return target instanceof HTMLButtonElement ||
        target instanceof HTMLAnchorElement ||
        (target instanceof HTMLElement && target.tagName === "SUMMARY");
}

function toggleDisclosure(panel: HTMLDetailsElement | null) {
    if (!panel || panel.hidden) return false;
    panel.open = !panel.open;
    panel.querySelector("summary")?.focus();
    void playChime("soft");
    return true;
}

function triggerFirstVisible(selectors: string[], root: ParentNode) {
    for (const selector of selectors) {
        const el = root.querySelector<HTMLButtonElement>(selector);
        if (el && !el.hidden && !el.disabled) {
            el.click();
            return true;
        }
    }
    return false;
}

/** Bind global keyboard shortcuts (Enter for dialog/confirm, HUD hotkeys) and valley easter eggs. */
export function mountKeyboardShortcuts(options: {
    root: HTMLElement;
    statusEl: HTMLElement;
    isRoomActive: () => boolean;
    isModalOpen: () => boolean;
    shouldSave: () => boolean;
    awardCrowns: (amount: number, reason: string) => void;
}) {
    const { root, statusEl, isRoomActive, isModalOpen, awardCrowns } = options;
    const tracker = createEasterEggTracker();
    const title = root.querySelector<HTMLElement>("header h1");
    const introGuide = root.querySelector<HTMLElement>("#intro-guide");
    const picker = root.querySelector<HTMLElement>("#picker");
    const createBtn = root.querySelector<HTMLButtonElement>("#create");
    const chapter = root.querySelector<HTMLDetailsElement>("#chapter");
    const toolsPanel = root.querySelector<HTMLDetailsElement>("#tools-panel");
    const companionPanel = root.querySelector<HTMLDetailsElement>("#companion-panel");
    const openMap = root.querySelector<HTMLButtonElement>("#open-map");
    const openHub = root.querySelector<HTMLButtonElement>("#open-valley-hub");
    const viewMode = root.querySelector<HTMLButtonElement>("#view-mode");

    let glowTimer = 0;
    let claimedInThisRun = false;

    function triggerKonami() {
        void playChime("fanfare");
        const alreadyClaimed = claimedInThisRun || readStorage(KONAMI_CLAIMED_KEY) === "1";
        if (!alreadyClaimed) {
            claimedInThisRun = true;
            if (options.shouldSave()) writeStorage(KONAMI_CLAIMED_KEY, "1");
            awardCrowns(EASTER_LANTERN_CROWNS, "golden lantern secret");
        }
        statusEl.textContent = alreadyClaimed
            ? "Lantern Secret! The valley's old fireflies hum an ancient tune."
            : `Lantern Secret! The valley's old fireflies hum an ancient tune. (+${EASTER_LANTERN_CROWNS} Crowns)`;
        root.classList.add("easter-lantern-glow");
        clearTimeout(glowTimer);
        glowTimer = window.setTimeout(() => root.classList.remove("easter-lantern-glow"), 4000);
    }

    function advanceDialogOrInteract() {
        const dialogButtons = [
            "#story-actions button:not(:disabled)",
            "#ferry-actions button:not(:disabled)",
            "#donate-market:not([hidden]):not(:disabled)",
        ];
        if (chapter && !chapter.hidden) {
            const hasPending = dialogButtons.some((sel) => {
                const btn = chapter.querySelector<HTMLButtonElement>(sel);
                return btn && !btn.hidden && !btn.disabled;
            });
            if (hasPending) {
                if (!chapter.open) {
                    chapter.open = true;
                    void playChime("soft");
                    return true;
                }
                return triggerFirstVisible(dialogButtons, chapter);
            }
        }
        return triggerWorldInteract();
    }

    function triggerWorldInteract() {
        if (triggerFirstVisible([
            "#harvest",
            "#explore",
            "#forage-action",
            "#garden-action",
            "#fish-action",
            "#talk-villager",
            "#visit-style-shop",
        ], root)) {
            return true;
        }
        if (chapter && !chapter.hidden && !chapter.open) {
            chapter.open = true;
            void playChime("soft");
            return true;
        }
        return false;
    }

    if (title) {
        title.classList.add("easter-title");
        title.addEventListener("click", () => {
            const reward = tracker.onTitleTap();
            if (!reward) return;
            void playChime("soft");
            statusEl.textContent = reward.message;
        });
    }

    window.addEventListener("keydown", (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target)) return;

        if (!event.repeat) {
            const easter = tracker.onKey(event.key);
            if (easter?.type === "konami") triggerKonami();
            else if (easter?.type === "phrase") {
                void playChime(easter.chime);
                statusEl.textContent = easter.message;
            }
        }

        if (isModalOpen()) return;

        if (event.key === "Enter") {
            if (isInteractiveFocused(event.target)) return;
            if (!isRoomActive()) {
                if (introGuide && !introGuide.hidden && triggerFirstVisible(["#continue-farm", "#enter-valley"], root)) {
                    event.preventDefault();
                    return;
                }
                if (picker && !picker.hidden && createBtn && !createBtn.hidden && !createBtn.disabled) {
                    event.preventDefault();
                    createBtn.click();
                }
                return;
            }
            if (advanceDialogOrInteract()) event.preventDefault();
            return;
        }

        if (!isRoomActive() || event.repeat) return;

        switch (event.key.toLowerCase()) {
            case "e":
                if (triggerWorldInteract()) event.preventDefault();
                break;
            case "q":
                if (toggleDisclosure(chapter)) event.preventDefault();
                break;
            case "t":
                if (toggleDisclosure(toolsPanel)) event.preventDefault();
                break;
            case "c":
                if (toggleDisclosure(companionPanel)) event.preventDefault();
                break;
            case "m":
                openMap?.click();
                event.preventDefault();
                break;
            case "h":
                openHub?.click();
                event.preventDefault();
                break;
            case "v":
                viewMode?.click();
                event.preventDefault();
                break;
            case "?":
                statusEl.textContent =
                    "Shortcuts: Enter dialog · E interact · Q quest · T tools · C companions · M map · H hub · V view · Esc close";
                event.preventDefault();
                break;
        }
    });

    return {
        interact() {
            if (isRoomActive() && !isModalOpen()) advanceDialogOrInteract();
        },
    };
}
