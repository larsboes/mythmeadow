import type { Wardrobe } from "../../domain/characters";
import type { StudyName } from "../render/avatar/avatar-cast";
import { btn, el, setPressed, setText } from "../ui/dom";
import type { Hanger } from "./outfit-rack";

const groups = ["All", "Dresses", "Layers", "Daywear", "Nordic"] as const;
type Group = typeof groups[number];
export type Outfit = Hanger & { card: HTMLButtonElement; group: Group };

/** A cut has one place on the rail, regardless of dyes, shoes or its illustrated substitute. */
export function outfitGroup(key: StudyName | undefined, preset?: number): Group {
    if (!key) return preset === 1 ? "Layers" : "Daywear";
    if (["mira-wayfarer", "mira-ferry", "mira-inlet", "mira-festival", "linnea-coastal",
        "linnea-midsummer", "linnea-riviera", "kit-poppy", "kit-sound", "mei-tea"].includes(key)) return "Dresses";
    if (["mira-chic", "kit-chic", "mei-chic", "linnea-stockholm", "mei-pearl", "mei-camellia",
        "mira-cloud", "mira-orchid", "linnea-breeze", "linnea-rose"].includes(key)) return "Layers";
    return "Daywear";
}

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

/** Browsing a filter never changes the draft. The arrows try on adjacent looks in that filter. */
export function mountOutfitRail(root: HTMLElement, style: Wardrobe, onChange: () => void, nordic: HTMLElement) {
    const heading = root.querySelector<HTMLElement>("#personal-heading")!;
    const edits = root.querySelector<HTMLElement>(".lookbook > .edits")!;
    const comparison = mountComparison(root, style, onChange);
    const current = el("strong");
    const index = el("small");
    const title = el("div", {}, current, index);
    title.setAttribute("aria-live", "polite");
    let items: Outfit[] = [];
    let filter: Group = "All";
    const visible = () => items.filter(item => filter === "All" || item.group === filter);
    const step = (direction: number) => {
        const choices = visible();
        let position = choices.findIndex(item => item.selected());
        if (position < 0 && direction < 0) position = 0;
        choices[(position + direction + choices.length) % choices.length]?.wear();
    };
    const previous = btn("‹", () => step(-1));
    previous.setAttribute("aria-label", "Try previous outfit");
    const next = btn("›", () => step(1));
    next.setAttribute("aria-label", "Try next outfit");
    const strip = el("div", { className: "look-rail" }, previous, title, next, comparison.toggle);
    const tabs = el("div", { className: "look-filters" });
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Filter outfits");
    const buttons = groups.map(group => {
        const button = btn(group, () => { filter = group; paint(); });
        tabs.append(button);
        return { button, group };
    });
    heading.after(strip, tabs);
    function paint() {
        const choices = visible();
        const active = items.find(item => item.selected());
        const position = active ? choices.indexOf(active) : -1;
        setText(current, active?.label ?? "Custom look");
        setText(index, position < 0 ? choices.length + " to try" : (position + 1) + " of " + choices.length);
        for (const { button, group } of buttons) {
            button.hidden = group !== "All" && !items.some(item => item.group === group);
            setPressed(button, filter === group);
        }
        tabs.hidden = items.length <= 3;
        for (const item of items) item.card.hidden = !choices.includes(item);
        nordic.hidden = !choices.some(item => item.group === "Nordic");
        edits.hidden = !choices.some(item => item.group !== "Nordic");
        return current.textContent!;
    }
    return (outfits: Outfit[], id: number, enabled: boolean) => {
        if (items !== outfits) filter = "All";
        items = outfits;
        comparison.sync(id, paint(), enabled);
    };
}
