import { createEasterEggTracker, EASTER_LANTERN_CROWNS } from "../domain/easter-eggs";
import { playChime } from "./audio";
import { readStorage, writeStorage } from "./storage/local";
import { setDisclosureOpen } from "./ui/disclosure";
import { isDialogOpen } from "./ui/modal";

const KONAMI_CLAIMED_KEY = "mythmeadow:easter-konami";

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
    status: (text: string) => void;
    isRoomActive: () => boolean;
    shouldSave: () => boolean;
    awardCrowns: (amount: number, reason: string) => void;
}) {
    const { root, status, isRoomActive, awardCrowns } = options;
    const tracker = createEasterEggTracker();
    const title = root.querySelector<HTMLElement>("header h1");
    const introGuide = root.querySelector<HTMLElement>("#intro-guide");
    const picker = root.querySelector<HTMLElement>("#picker");
    const createBtn = root.querySelector<HTMLButtonElement>("#create");
    const chapter = root.querySelector<HTMLDetailsElement>("#chapter");
    const board = root.querySelector<HTMLDetailsElement>("#delivery-board");
    const panelKeys = new Map([
        ["q", chapter],
        ["t", root.querySelector<HTMLDetailsElement>("#tools-panel")],
        ["c", root.querySelector<HTMLDetailsElement>("#companion-panel")],
    ]);
    const openMap = root.querySelector<HTMLButtonElement>("#open-map");
    const openHub = root.querySelector<HTMLButtonElement>("#open-valley-hub");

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
        status(alreadyClaimed
            ? "Lantern Secret! The valley's old fireflies hum an ancient tune."
            : `Lantern Secret! The valley's old fireflies hum an ancient tune. (+${EASTER_LANTERN_CROWNS} Crowns)`);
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
                    // Leave focus in place so the next Enter can advance the dialogue.
                    setDisclosureOpen(chapter, true, { focusSummary: false });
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
        if (board && !board.hidden && !board.open) {
            setDisclosureOpen(board, true);
            void playChime("soft");
            return true;
        }
        if (chapter && !chapter.hidden && !chapter.open) {
            setDisclosureOpen(chapter, true, { focusSummary: false });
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
            status(reward.message);
        });
    }

    window.addEventListener("keydown", (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target)) return;

        if (!event.repeat) {
            const easter = tracker.onKey(event.key);
            if (easter?.type === "konami") triggerKonami();
            else if (easter?.type === "phrase") {
                void playChime(easter.chime);
                status(easter.message);
            }
        }

        if (isDialogOpen(root.ownerDocument)) return;

        if (event.key === "Enter") {
            if (isInteractiveFocused(event.target)) return;
            if (!isRoomActive()) {
                // A held Enter must not confirm both the welcome and the wardrobe.
                if (event.repeat || (event.target instanceof Element && event.target.closest(".dressing-room"))) return;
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

        const key = event.key.toLowerCase();
        const panel = panelKeys.get(key);
        if (panel && !panel.hidden) {
            setDisclosureOpen(panel, !panel.open);
            void playChime("soft");
            event.preventDefault();
            return;
        }

        switch (key) {
            case "e":
                if (triggerWorldInteract()) event.preventDefault();
                break;
            case "m":
                openMap?.click();
                event.preventDefault();
                break;
            case "h":
                openHub?.click();
                event.preventDefault();
                break;
            case "?":
                status("Shortcuts: Enter dialog · E interact · Q quest · T tools · C companions · M map · H hub · Esc close");
                event.preventDefault();
                break;
        }
    });

    return {
        interact() {
            if (isRoomActive() && !isDialogOpen(root.ownerDocument)) advanceDialogOrInteract();
        },
    };
}
