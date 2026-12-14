import {
    characters, collectionName, collectionWardrobe, defaultWardrobe, lookFields, styleCollections,
    wardrobe, wardrobeFields, type Wardrobe,
} from "../../domain/characters";
import { steps } from "../../domain/tailoring";
import { btn, el, setPressed, setText } from "../ui/dom";

// Columns in wardrobe.webp. Use the character's own hair and shoes for each cut.
const outfits = [
    { name: "Signature", collection: undefined, ease: 0, sleeve: 0 },
    { name: "Chic", collection: styleCollections[0], ease: -2, sleeve: 1 },
    { name: "Légère", collection: styleCollections[3], ease: 2, sleeve: -2 },
] as const;
const palettes = [
    { name: "Natural", hair: 0, skin: 0 },
    { name: "Blonde · Ivory", hair: 5, skin: 2 },
    { name: "Copper · Fair", hair: 6, skin: 1 },
] as const;

/** Pair a garment cut and haircut without changing the face, hair dye or body measurements. */
export function mountLookbook(root: HTMLElement, style: Wardrobe, onChange: () => void) {
    const panel = root.querySelector<HTMLElement>(".lookbook")!;
    const edits = panel.querySelector<HTMLElement>(".edits")!;
    const pairs = panel.querySelector<HTMLElement>(".palette-pairs")!;
    const items = wardrobeFields.filter(key => !["face", "skin", "hair", "eyes", "marks", "brows"].includes(key));
    let appearance = 0;
    const cards = outfits.map(({ name, collection, ease, sleeve }, i) => {
        const image = el("span", { className: "outfit-art" });
        image.style.backgroundPositionX = `${i * 100 / (outfits.length - 1)}%`;
        const caption = el("small");
        const outfit = () => collection ? collectionWardrobe(collection, appearance) : defaultWardrobe;
        const card = btn([image, el("strong", { text: name }), caption], () => {
            const look = outfit();
            for (const key of items) style[key] = look[key];
            style.ease = steps.indexOf(ease);
            style.sleeve = steps.indexOf(sleeve);
            onChange();
        });
        edits.append(card);
        return () => {
            const look = outfit();
            setPressed(card, items.every(key => style[key] === look[key]));
            image.style.backgroundPositionY = `${appearance * 100 / (characters.length - 1)}%`;
            setText(caption, collection ? collectionName(collection, appearance) : characters[appearance]!.role);
        };
    });
    const chips = palettes.map(({ name, hair, skin }) => {
        const sample = el("span");
        const button = btn([sample, el("span", { text: name })], () => {
            Object.assign(style, { hair, skin });
            onChange();
        });
        pairs.append(button);
        return () => {
            const character = characters[appearance]!;
            const dye = wardrobe.hair[hair].color || character.hair;
            const tone = wardrobe.skin[skin].color || character.skin;
            sample.style.background = `linear-gradient(115deg, ${dye} 50%, ${tone} 50%)`;
            setPressed(button, hair === style.hair && skin === style.skin);
        };
    });
    return {
        panel,
        sync(id: number) {
            appearance = id;
            for (const update of [...cards, ...chips]) update();
        },
    };
}

/** One undo step per gesture. History holds wardrobe values, never purchases or saved looks. */
export function editHistory(root: HTMLElement, style: Wardrobe, refresh: () => void) {
    const undo = root.querySelector<HTMLButtonElement>("#undo-style")!;
    const redo = root.querySelector<HTMLButtonElement>("#redo-style")!;
    let states = [{ ...style }];
    let index = 0;
    let dragging = false;
    function sync() {
        undo.disabled = !index;
        redo.disabled = index === states.length - 1;
    }
    function restore(delta: number) {
        index += delta;
        Object.assign(style, states[index]);
        sync();
        refresh();
    }
    undo.onclick = () => restore(-1);
    redo.onclick = () => restore(1);
    root.addEventListener("change", () => { dragging = false; });
    sync();
    return {
        reset() {
            states = [{ ...style }];
            index = 0;
            dragging = false;
            sync();
        },
        record(range = false) {
            if (lookFields.every(key => states[index]![key] === style[key])) return;
            if (!range || !dragging) index++;
            states.splice(index, states.length, { ...style });
            if (states.length > 50) { states.shift(); index--; }
            dragging = range;
            sync();
        },
    };
}
