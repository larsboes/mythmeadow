import type { Wardrobe } from "../../domain/characters";
import { writeNamedLooks, type NamedLook } from "../storage/profile";
import { setSelectOptions } from "../ui/dom";

/** The most saved looks a profile keeps; cloud saves enforce the same cap (`readCloudSave`). */
const MAX_LOOKS = 12;

/** Saved outfits: a picker, a name field, and save and remove buttons inside `root`. */
export function mountNamedLooks(options: {
    root: HTMLElement;
    initial: NamedLook[];
    shouldSave: () => boolean;
    onQueueCloud: () => void;
    currentStyle: () => Wardrobe;
    applyLook: (style: Wardrobe) => void;
}) {
    const { root } = options;
    const select = root.querySelector<HTMLSelectElement>("#named-looks")!;
    const lookName = root.querySelector<HTMLInputElement>("#look-name")!;
    const save = root.querySelector<HTMLButtonElement>("#save-look")!;
    const remove = root.querySelector<HTMLButtonElement>("#remove-look")!;
    let looks = options.initial;

    function render(selected = "") {
        setSelectOptions(select, [{ label: "Saved looks", value: "" },
            ...looks.map(({ name }) => ({ label: name, value: name }))]);
        select.value = selected;
        remove.disabled = !select.value;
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
        clearSelection,
        /** Replace the list after a cloud restore, without writing it back. */
        replace(next: NamedLook[]) {
            looks = next;
            clearSelection();
            render();
        },
    };
}
