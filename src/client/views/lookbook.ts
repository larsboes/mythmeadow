import {
    characters, collectionName, collectionWardrobe, lookFields, styleCollections,
    wardrobe, wardrobeFields, type Wardrobe,
} from "../../domain/characters";
import { blowout, nordicLook, nordicLooks } from "../render/avatar/avatar-nordic";
import { castEnabled, castStudy, fittedLook, signatureWardrobe } from "../render/avatar/avatar-cast";
import { steps } from "../../domain/tailoring";
import { btn, el, setPressed, setText } from "../ui/dom";

const miraCards = new URL("../../../art/characters/ui/mira-cards.webp", import.meta.url).href;

/** Card order matches both the illustrated sheet and the fitted cards. */
export const outfits = [
    { name: "Signature", collection: undefined, ease: 0, sleeve: 0 },
    { name: "Chic", collection: styleCollections[0], ease: -2, sleeve: 1 },
    { name: "Légère", collection: styleCollections[3], ease: 2, sleeve: -2 },
] as const;

/** Start from this character’s own clothes and haircut, with the card’s fit. */
export function cardLook(appearance: number, { collection, ease, sleeve }: typeof outfits[number]) {
    const look = collection ? collectionWardrobe(collection, appearance) : signatureWardrobe(appearance);
    look.ease = steps.indexOf(ease);
    look.sleeve = steps.indexOf(sleeve);
    return look;
}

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
    const cards = outfits.map((preset, i) => {
        const { name, collection } = preset;
        const image = el("span", { className: "outfit-art" });
        image.style.backgroundPositionX = `${i * 100 / (outfits.length - 1)}%`;
        const caption = el("small");
        const card = btn([image, el("strong", { text: name }), caption], () => {
            const look = cardLook(appearance, preset);
            for (const key of items) style[key] = look[key];
            style.ease = look.ease;
            style.sleeve = look.sleeve;
            onChange();
        });
        edits.append(card);
        return () => {
            const look = cardLook(appearance, preset);
            setPressed(card, items.every(key => style[key] === look[key]));
            const fittedCards = characters[appearance]!.name === "Mira" && castEnabled("Mira");
            image.style.backgroundImage = fittedCards ? `url("${miraCards}")` : "";
            image.style.backgroundPositionY = `${appearance * 100 / (characters.length - 1)}%`;
            setText(caption, collection ? collectionName(collection, appearance) : fittedCards ? wardrobe.top[look.top]! : characters[appearance]!.role);
        };
    });
    const nordic = el("section", { className: "nordic" });
    const cuts = el("div", { className: "edits" });
    const textures = el("div", { className: "studio-choices" });
    nordic.setAttribute("aria-label", "Nordic collection");
    nordic.append(el("h3", { text: "Nordic" }), cuts, textures);
    edits.after(nordic);
    const nordicCards = nordicLooks.map((row, i) => {
        const { dress, fits } = castStudy(row.key)!;
        const card = btn([el("strong", { text: outfits[i]!.name }), el("small", { text: row.label })], () => {
            dress(style);
            onChange();
        });
        cuts.append(card);
        return () => setPressed(card, fits(style));
    });
    const textureButtons = [["Straight", blowout], ["Curly", 0]] as const;
    const haircuts = textureButtons.map(([name, hairStyle]) => {
        const button = btn(name, () => {
            style.hairStyle = hairStyle;
            onChange();
        });
        textures.append(button);
        return () => setPressed(button, style.hairStyle === hairStyle);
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
            const key = castEnabled(character.name) && fittedLook(character.name, style);
            const pigments = key ? castStudy(key)!.recipe.pigments : undefined;
            const dye = wardrobe.hair[hair].color || (pigments ? `rgb(${pigments.hair})` : character.hair);
            const tone = wardrobe.skin[skin].color || (pigments ? `rgb(${pigments.skin})` : character.skin);
            sample.style.background = `linear-gradient(115deg, ${dye} 50%, ${tone} 50%)`;
            setPressed(button, hair === style.hair && skin === style.skin);
        };
    });
    return {
        panel,
        sync(id: number) {
            appearance = id;
            nordic.hidden = characters[id]!.name !== "Kit" || !castEnabled("Kit");
            textures.hidden = !nordicLook(style);
            for (const update of [...cards, ...nordicCards, ...haircuts, ...chips]) update();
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
