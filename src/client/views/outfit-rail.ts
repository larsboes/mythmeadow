import type { Wardrobe } from "../../domain/characters";
import { btn, el, setPressed, setText } from "../ui/dom";
import type { Hanger } from "./outfit-rack";

/** Pin a complete draft, not a catalog preset. Swapping is an ordinary, undoable edit, never a purchase. */
function mountComparison(root: HTMLElement, style: Wardrobe, onChange: () => void) {
    const pinned = new Map<number, { draft: Wardrobe; label: string; image: HTMLCanvasElement }>();
    let appearance = 0;
    let label = "";
    let allowed = false;
    const caption = el("strong");
    const photo = btn([], () => {
        const previous = pinned.get(appearance);
        if (!allowed || !previous) return;
        pin();
        Object.assign(style, previous.draft);
        onChange();
    }, { className: "pinned-look" });
    root.querySelector(".mirror-stage")!.append(photo);
    const toggle = btn("Pin look", () => {
        if (!allowed) return;
        if (!pinned.delete(appearance)) pin();
        refresh();
    }, { className: "pin-look" });

    function pin() {
        const image = el("canvas");
        image.width = 144;
        image.height = 240;
        image.setAttribute("aria-hidden", "true");
        const draft = { ...style };
        pinned.set(appearance, { draft, label, image });
        // Each draft owns its canvas. A late render cannot replace a newer pin.
        const id = appearance;
        void import("../render/avatar/avatar-card").then(({ renderCard }) =>
            renderCard(image.getContext("2d")!, id, draft)).catch(() => { image.hidden = true; });
    }

    function refresh() {
        const reference = pinned.get(appearance);
        photo.hidden = !allowed || !reference;
        setPressed(toggle, !!reference);
        setText(toggle, reference ? "Unpin" : "Pin look");
        if (!allowed || !reference || photo.firstElementChild === reference.image) return;
        setText(caption, reference.label);
        photo.setAttribute("aria-label", "Swap with pinned look: " + reference.label);
        photo.replaceChildren(reference.image, caption, el("small", { text: "Swap" }));
    }
    return {
        toggle,
        sync(id: number, title: string, enabled: boolean) {
            appearance = id;
            label = title;
            allowed = enabled;
            refresh();
        },
    };
}

/** The arrows try on adjacent cards. Unlike rack navigation, they change the draft. */
export function mountOutfitRail(root: HTMLElement, style: Wardrobe, onChange: () => void) {
    const comparison = mountComparison(root, style, onChange);
    const current = el("strong");
    const index = el("small");
    const title = el("h3", {}, current, index);
    title.setAttribute("aria-live", "polite");
    let items: Hanger[] = [];
    function step(direction: number) {
        const position = items.findIndex(item => item.selected());
        const start = position < 0 && direction < 0 ? 0 : position;
        items[(start + direction + items.length) % items.length]?.wear();
    }
    const previous = btn("‹", () => step(-1));
    previous.setAttribute("aria-label", "Try previous outfit");
    const next = btn("›", () => step(1));
    next.setAttribute("aria-label", "Try next outfit");
    const rail = el("div", { className: "look-rail" }, previous, title, next, comparison.toggle);
    root.querySelector(".lookbook")!.prepend(rail);
    return (outfits: Hanger[], id: number, enabled: boolean) => {
        items = outfits;
        const active = items.find(item => item.selected());
        const label = active?.label ?? "Custom look";
        setText(current, label);
        setText(index, active ? (items.indexOf(active) + 1) + " of " + items.length : items.length + " outfits");
        comparison.sync(id, label, enabled);
    };
}
