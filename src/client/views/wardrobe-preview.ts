import type { Wardrobe } from "../../domain/characters";
import { el } from "../ui/dom";

export type TryOn = (button: HTMLButtonElement, edit: (copy: Wardrobe) => void, appearance?: number) => HTMLButtonElement;

/** Only the mirror sees the temporary copy. History, purchases and farm entry read the committed draft. */
export function mountTryOn(root: HTMLElement, style: Wardrobe, selected: () => number,
    draw: (id: number, draft: Wardrobe) => void) {
    const stage = root.querySelector<HTMLElement>("#turntable")!;
    const label = el("span", { className: "try-label", text: "Preview" });
    label.hidden = true;
    stage.parentElement!.append(label);
    let current: HTMLButtonElement | undefined;
    let frame = 0;

    function clear(restore = true) {
        if (!current) return;
        cancelAnimationFrame(frame);
        current.removeAttribute("data-trying");
        current = undefined;
        label.hidden = true;
        if (restore) draw(selected(), style);
    }

    const bind: TryOn = (button, edit, appearance) => {
        function show() {
            if (button === current || button.disabled) return;
            clear(false);
            current = button;
            button.dataset.trying = "";
            label.hidden = false;
            // Crossing multiple cards in a frame needs only the last mesh.
            frame = requestAnimationFrame(() => {
                const copy = { ...style };
                edit(copy);
                draw(appearance ?? selected(), copy);
            });
        }
        const leave = () => { if (current === button) clear(); };
        button.addEventListener("pointerenter", event => {
            if (event.pointerType === "mouse" && !event.buttons) show();
        });
        button.addEventListener("pointerleave", leave);
        button.addEventListener("focus", show);
        button.addEventListener("click", leave);
        button.addEventListener("blur", leave);
        return button;
    };
    root.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !current) return;
        event.preventDefault();
        clear();
    });
    return { bind, clear };
}
