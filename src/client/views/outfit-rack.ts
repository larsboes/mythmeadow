import type { Wardrobe } from "../../domain/characters";
import type { TryOn } from "./wardrobe-preview";
import { btn, el, setPressed, setText } from "../ui/dom";

export type Hanger = {
    label: string;
    image: HTMLElement;
    wear: () => void;
    apply: (draft: Wardrobe) => void;
    selected: () => boolean;
};

/** Page through the gallery without moving keyboard focus or changing clothes on navigation. */
export function mountRack(root: HTMLElement, tryOn: TryOn) {
    const rack = root.querySelector<HTMLElement>("#outfit-rack")!;
    const label = el("span", { className: "hanger-label" });
    label.setAttribute("aria-live", "polite");
    let start = 0;
    let items: Hanger[] = [];
    let last: Hanger | undefined;
    const hooks = [0, 1, 2].map(index => {
        const item = () => items[(start + index) % items.length]!;
        const hook = btn([], () => { if (!rack.hidden) item().wear(); }, { className: "hanger" });
        hook.onfocus = hook.onpointerenter = () => setText(label, item().label);
        hook.onblur = hook.onpointerleave = () => setText(label, last?.label ?? "Try a look");
        return tryOn(hook, copy => item().apply(copy));
    });
    function arrow(text: string, title: string, direction: number) {
        const button = btn(text, () => {
            start = (start + direction + items.length) % items.length;
            paint();
        }, { title });
        button.setAttribute("aria-label", title);
        return button;
    }
    const arrows = el("div", { className: "rack-arrows" },
        arrow("‹", "Previous hanger", -1), arrow("›", "Next hanger", 1));
    rack.append(el("div", { className: "hangers" }, ...hooks), label, arrows);
    function paint() {
        hooks.forEach((hook, index) => {
            const item = items[(start + index) % items.length]!;
            if (hook.title !== item.label) {
                hook.title = item.label;
                hook.setAttribute("aria-label", "Try on " + item.label);
                hook.replaceChildren(item.image.cloneNode(true));
            }
            setPressed(hook, item === last);
        });
        setText(label, last?.label ?? "Try a look");
    }
    return (outfits: Hanger[], enabled: boolean) => {
        rack.hidden = !enabled;
        if (!enabled) return;
        const changed = items !== outfits;
        items = outfits;
        const active = items.find(row => row.selected());
        if (changed) {
            start = 0;
            arrows.hidden = items.length <= hooks.length;
            for (const hook of hooks) hook.title = "";
        }
        if (active && (changed || last !== active)) {
            const index = items.indexOf(active);
            if ((index - start + items.length) % items.length >= hooks.length) start = index;
        }
        last = active;
        paint();
    };
}
