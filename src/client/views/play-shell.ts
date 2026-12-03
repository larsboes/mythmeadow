import { setDisclosureOpen } from "../ui/disclosure";
import { isDialogOpen } from "../ui/modal";

const openHudPanel = "details[name='farm-hud'][open]";

/** Switch from the character picker to the larger play layout and manage its disclosures. */
export function mountPlayShell(root: HTMLElement) {
    const menu = root.querySelector<HTMLDetailsElement>("#game-menu")!;
    const tools = root.querySelector<HTMLDetailsElement>("#tools-panel")!;
    const settings = root.querySelector<HTMLElement>("#game-settings")!;
    const doc = root.ownerDocument;

    root.addEventListener("click", (event) => {
        if (!(event.target instanceof Node)) return;
        for (const panel of root.querySelectorAll<HTMLDetailsElement>(openHudPanel)) {
            if (!panel.contains(event.target)) setDisclosureOpen(panel, false, { focusSummary: false });
        }
    });
    doc.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || event.defaultPrevented || isDialogOpen(doc)) return;
        const panel = root.querySelector<HTMLDetailsElement>(openHudPanel);
        if (!panel) return;
        event.preventDefault();
        setDisclosureOpen(panel, false);
    });

    return {
        enter() {
            root.classList.add("playing");
            settings.append(...root.querySelectorAll("[data-play-setting]"));
            menu.hidden = tools.hidden = false;
        },
    };
}
