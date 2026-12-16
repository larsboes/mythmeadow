import type { Wardrobe } from "../../domain/characters";
import { btn, el, setText } from "../ui/dom";
import { mountDialog } from "../ui/modal";

const angles = [["Front", 0], ["Side", Math.PI / 2], ["Back", Math.PI]] as const;

/** Render the draft only on request. The turntable camera, purchases and undo stack stay untouched. */
export function mountOutfitViews(root: HTMLElement, current: () => { appearance: number; style: Wardrobe }) {
    const openButton = btn("Three views", () => {});
    openButton.setAttribute("aria-haspopup", "dialog");
    root.querySelector(".portrait-name")!.append(openButton);
    const closeButton = btn("Close", () => {});
    const heading = el("h2", { text: "Outfit views" });
    heading.id = "outfit-views-title";
    const pictures = el("div", { className: "outfit-angles" });
    const dialog = el("dialog", { className: "outfit-views" }, el("div", {}, heading, closeButton), pictures);
    dialog.setAttribute("aria-labelledby", heading.id);
    root.append(dialog);

    async function show() {
        const { appearance, style } = current();
        const draft = { ...style };
        const status = el("p", { text: "Drawing outfit…" });
        status.setAttribute("role", "status");
        pictures.replaceChildren(status);
        try {
            const { renderCard } = await import("../render/avatar/avatar-card");
            const views = await Promise.all(angles.map(async ([label, yaw]) => {
                const picture = el("canvas");
                picture.width = 288;
                picture.height = 480;
                picture.setAttribute("role", "img");
                picture.setAttribute("aria-label", label);
                await renderCard(picture.getContext("2d")!, appearance, draft, { yaw, tilt: 0, center: 1.65, zoom: .56 });
                return el("figure", {}, picture, el("figcaption", { text: label }));
            }));
            if (status.parentNode) pictures.replaceChildren(...views);
        } catch {
            setText(status, "Could not draw the outfit. Close and reopen to try again.");
        }
    }

    mountDialog(dialog, { openButton, closeButton, onOpen: show, onClose: () => pictures.replaceChildren() });
}
