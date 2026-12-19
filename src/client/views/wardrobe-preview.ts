import { characters, type Wardrobe } from "../../domain/characters";
import { offeredLook } from "../render/avatar/avatar-cast";
import { el } from "../ui/dom";

export type TryOn = (button: HTMLButtonElement, edit: (copy: Wardrobe) => void, appearance?: number) => HTMLButtonElement;

/**
 * Only the mirror sees the temporary copy. History, purchases and farm entry read the committed draft.
 * Every bound choice is offered only while its edit leaves the draft on a fitted look: `offer` marks the others
 * `data-unfitted`, which the stylesheet hides. The rule reads the cast table, so new fitted looks widen the offer.
 */
export function mountTryOn(root: HTMLElement, style: Wardrobe, selected: () => number,
    draw: (id: number, draft: Wardrobe) => void) {
    const stage = root.querySelector<HTMLElement>("#turntable")!;
    const label = el("span", { className: "try-label", text: "Preview" });
    label.hidden = true;
    stage.parentElement!.append(label);
    let current: HTMLButtonElement | undefined;
    let frame = 0;
    type Choice = { edit: (copy: Wardrobe) => void; appearance?: number };
    const choices = new WeakMap<HTMLButtonElement, Choice>();
    // Weak references let rebuilt card lists drop their old buttons.
    const bound = new Set<WeakRef<HTMLButtonElement>>();

    function clear(restore = true) {
        if (!current) return;
        cancelAnimationFrame(frame);
        current.removeAttribute("data-trying");
        current = undefined;
        label.hidden = true;
        if (restore) draw(selected(), style);
    }

    /** Hide the choice if its edit leaves no fitted look for its character. */
    function mark(button: HTMLButtonElement, { edit, appearance }: Choice) {
        const character = characters[appearance ?? selected()]!.name;
        const copy = { ...style };
        edit(copy);
        button.toggleAttribute("data-unfitted", offeredLook(character, copy) === undefined);
    }

    const bind: TryOn = (button, edit, appearance) => {
        choices.set(button, { edit, appearance });
        bound.add(new WeakRef(button));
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
        button.addEventListener("pointermove", event => {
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
    /** Mark every bound choice. Call after every draft change and after a view rebuilds its choices. */
    function offer() {
        for (const ref of bound) {
            const button = ref.deref();
            if (button) mark(button, choices.get(button)!);
            else bound.delete(ref);
        }
    }
    return { bind, clear, offer };
}
