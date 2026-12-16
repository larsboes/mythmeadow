import { lookFields, type Wardrobe } from "../../domain/characters";
import { writeNamedLooks, type NamedLook } from "../storage/profile";
import type { TryOn } from "./wardrobe-preview";
import { btn, el, setPressed, setSelectOptions } from "../ui/dom";

/** The most saved looks a profile keeps; cloud saves enforce the same cap (`readCloudSave`). */
const MAX_LOOKS = 12;

/** Saved outfits: a picker, a name field, and save and remove buttons inside `root`. */
export function mountNamedLooks(options: {
    root: HTMLElement;
    initial: NamedLook[];
    tryOn: TryOn;
    shouldSave: () => boolean;
    onQueueCloud: () => void;
    appearance: () => number;
    currentStyle: () => Wardrobe;
    applyLook: (style: Wardrobe) => void;
}) {
    const { root } = options;
    const select = root.querySelector<HTMLSelectElement>("#named-looks")!;
    const lookName = root.querySelector<HTMLInputElement>("#look-name")!;
    const save = root.querySelector<HTMLButtonElement>("#save-look")!;
    const remove = root.querySelector<HTMLButtonElement>("#remove-look")!;
    let looks = options.initial;
    const gallery = root.querySelector<HTMLElement>(".saved-cards")!;
    const drawer = root.querySelector<HTMLDetailsElement>(".saved-picker")!;
    let painted: number | undefined;
    let cards: HTMLButtonElement[] = [];

    function sync() {
        if (!drawer.open || drawer.hidden) return;
        const id = options.appearance();
        if (painted !== id) {
            painted = id;
            cards = looks.map(({ name, style }) => {
                const picture = el("canvas");
                picture.width = 120;
                picture.height = 200;
                picture.setAttribute("aria-hidden", "true");
                const button = btn([picture, el("span", { text: name })], () => {
                    select.value = name;
                    select.dispatchEvent(new Event("change"));
                });
                return options.tryOn(button, copy => Object.assign(copy, style));
            });
            gallery.replaceChildren(...cards);
            if (cards.length) void paintSaved(id, cards);
        }
        const current = options.currentStyle();
        cards.forEach((card, i) => setPressed(card, lookFields.every(field => looks[i]!.style[field] === current[field])));
    }

    // Render custom combinations only when requested, one at a time. Never attach a stale draft.
    async function paintSaved(id: number, batch: HTMLButtonElement[]) {
        for (const [i, card] of batch.entries()) {
            if (cards !== batch) return;
            const canvas = card.querySelector("canvas")!;
            try {
                const { renderCard } = await import("../render/avatar/avatar-card");
                if (cards !== batch) return;
                await renderCard(canvas.getContext("2d", { willReadFrequently: true })!, id, looks[i]!.style);
            } catch {
                canvas.hidden = true; // Keep a saved look selectable if its art is offline.
            }
            await new Promise(resolve => requestAnimationFrame(resolve));
        }
    }
    drawer.ontoggle = sync;

    function render(selected = "") {
        setSelectOptions(select, [{ label: "Saved looks", value: "" },
            ...looks.map(({ name }) => ({ label: name, value: name }))]);
        select.value = selected;
        remove.disabled = !select.value;
        painted = undefined;
        cards = [];
        sync();
    }

    function clearSelection() {
        select.value = lookName.value = "";
        lookName.setCustomValidity("");
        remove.disabled = true;
        save.textContent = "Save look";
    }

    function store(selected = "") {
        render(selected);
        if (!options.shouldSave()) return;
        writeNamedLooks(looks);
        options.onQueueCloud();
    }

    select.onchange = () => {
        const saved = looks.find(({ name }) => name === select.value);
        remove.disabled = !saved;
        if (!saved) return clearSelection();
        lookName.value = saved.name;
        save.textContent = "Update look";
        options.applyLook(saved.style);
    };
    save.onclick = () => {
        const name = lookName.value.trim().slice(0, 32);
        if (!name) { lookName.focus(); return; }
        const existing = looks.findIndex((look) => look.name === name);
        const look = { name, style: { ...options.currentStyle() } };
        if (existing >= 0) looks[existing] = look;
        else if (looks.length < MAX_LOOKS) looks.push(look);
        else {
            lookName.setCustomValidity("Remove a saved look before adding another.");
            lookName.reportValidity();
            return;
        }
        store(name);
        save.textContent = "Update look";
    };
    lookName.oninput = () => {
        lookName.setCustomValidity("");
        save.textContent = looks.some(look => look.name === lookName.value.trim()) ? "Update look" : "Save look";
    };
    remove.onclick = () => {
        looks = looks.filter(({ name }) => name !== select.value);
        clearSelection();
        store();
    };
    render();

    return {
        list: (): readonly NamedLook[] => looks,
        clearSelection, sync,
        /** Replace the list after a cloud restore, without writing it back. */
        replace(next: NamedLook[]) {
            looks = next;
            clearSelection();
            render();
        },
    };
}
