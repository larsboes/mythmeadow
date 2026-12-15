import {
    characters, collectionClothes, collectionHair, collectionName, collectionWardrobe, lookFields, shopFields, styleCollections,
    wardrobe, wardrobeFields, type StyleShop, type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import { blowout, nordicLook, nordicLooks } from "../render/avatar/avatar-nordic";
import { cast, castEnabled, castStudy, fittedLook, signatureWardrobe } from "../render/avatar/avatar-cast";
import { playChime } from "../audio";
import { collectionArt, extraCards, studioArt } from "./outfit-art";
import { steps } from "../../domain/tailoring";
import { btn, el, setPressed, setText } from "../ui/dom";

import { lookCopy } from "./studio";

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

/** Keep the same buttons when switching characters so keyboard focus survives a refresh. */
function mountCollections(root: HTMLElement, style: Wardrobe, onChange: () => void) {
    const more = root.querySelector<HTMLDetailsElement>(".preset-picker")!;
    const content = root.querySelector<HTMLElement>(".wardrobe-content")!;
    const presets = root.querySelector<HTMLElement>("#style-collections")!;
    more.ontoggle = () => {
        if (!more.open) return;
        // Scroll the editor, not the whole page and its character preview.
        if (content.scrollHeight > content.clientHeight) {
            content.scrollTop += more.getBoundingClientRect().top - content.getBoundingClientRect().top;
        } else {
            more.querySelector("summary")!.scrollIntoView({ block: "start" });
        }
    };
    let selectedLook = 0;
    let shop: StyleShop | undefined;
    let fields: readonly WardrobeField[] = wardrobeFields;
    let pictured: number | undefined;
    const collectionButtons = styleCollections.map((collection) => {
        const label = el("span");
        const button = btn([label], () => {
            if (shop !== "salon") {
                const outfit: Partial<Wardrobe> = {
                    outerwear: 0, outerDye: 0, bottom: 0, onePiece: 0,
                    shoeDye: 0, hatDye: 0, eyewear: 0, earrings: 0, neckwear: 0, bag: 0, marks: 0,
                    ...collectionClothes(collection, selectedLook),
                };
                for (const field of fields) style[field] = outfit[field] ?? style[field];
            }
            if (shop !== "tailor") Object.assign(style, collectionHair(collection, selectedLook));
            void playChime("soft");
            onChange();
        });
        presets.append(button);
        return { button, label, collection };
    });

    return (appearance: number, kind?: StyleShop) => {
        selectedLook = appearance;
        shop = kind;
        fields = shop ? shopFields[shop] : wardrobeFields;
        collectionButtons.forEach(({ button, label, collection }, column) => {
            if (pictured !== selectedLook) {
                button.replaceChildren(collectionArt(selectedLook, column), label);
                setText(label, collectionName(collection, selectedLook));
            }
            const outfit = {
                ...(shop !== "salon" ? collectionClothes(collection, selectedLook) : {}),
                ...(shop !== "tailor" ? collectionHair(collection, selectedLook) : {}),
            };
            const selected = Object.entries(outfit).every(([field, value]) =>
                !fields.includes(field as WardrobeField) || style[field as WardrobeField] === value);
            setPressed(button, selected);
        });
        pictured = selectedLook;
    };
}

/** Pair a garment cut and haircut without changing the face, hair dye or body measurements. */
export function mountLookbook(root: HTMLElement, style: Wardrobe, onChange: () => void) {
    const panel = root.querySelector<HTMLElement>(".lookbook")!;
    const syncCollections = mountCollections(root, style, onChange);
    const edits = panel.querySelector<HTMLElement>(".edits")!;
    const pairs = panel.querySelector<HTMLElement>(".palette-pairs")!;
    const items = wardrobeFields.filter(key => !["face", "skin", "hair", "eyes", "marks", "brows"].includes(key));
    let appearance = 0;
    const heading = panel.querySelector<HTMLElement>("#personal-heading")!;
    let cards: (() => void)[] = [];
    function personalCards(id: number) {
        const character = characters[id]!;
        setText(heading, `${character.name}’s wardrobe`);
        edits.replaceChildren();
        const fitted = castEnabled(character.name);
        const featured = new Set<string>();
        const primary = outfits.map((preset, i) => {
            const look = cardLook(id, preset);
            const key = fitted && fittedLook(character.name, look);
            if (key) featured.add(key);
            const caption = preset.collection ? collectionName(preset.collection, id)
                : key ? lookCopy[key].label : character.role;
            const extra = extraCards.findIndex(row => row.appearance === id && row.preset === preset.collection);
            const image = fitted && (key || extra >= 0) ? studioArt(key || extra) : el("span", { className: "outfit-art" });
            if (!fitted) {
                image.style.backgroundPositionX = `${i * 100 / (outfits.length - 1)}%`;
                image.style.backgroundPositionY = `${id * 100 / (characters.length - 1)}%`;
            }
            const card = btn([image, el("small", { text: preset.name }), el("strong", { text: caption })], () => {
                for (const field of items) style[field] = look[field];
                style.ease = look.ease;
                style.sleeve = look.sleeve;
                onChange();
            });
            edits.append(card);
            return () => setPressed(card, items.every(field => style[field] === look[field]));
        });
        if (!fitted) return primary;
        const extras = cast.filter(row => row.character === character.name && !featured.has(row.key)
            && !nordicLooks.some(n => n.key === row.key));
        for (const row of extras) {
            const card = btn([studioArt(row.key), el("strong", { text: lookCopy[row.key].label })], () => {
                row.dress(style);
                onChange();
            });
            edits.append(card);
            primary.push(() => setPressed(card, row.fits(style)));
        }
        return primary;
    }
    const nordic = el("section", { className: "nordic" });
    const cuts = el("div", { className: "edits" });
    const textures = el("div", { className: "studio-choices" });
    nordic.setAttribute("aria-label", "Nordic collection");
    nordic.append(el("h3", { text: "Nordic" }), cuts, textures);
    edits.after(nordic);
    const nordicCards = nordicLooks.map((row, i) => {
        const { dress, fits } = castStudy(row.key)!;
        const card = btn([studioArt(row.key), el("strong", { text: outfits[i]!.name }), el("small", { text: row.label })], () => {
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
        sync(id: number, shop?: StyleShop) {
            if (!cards.length || appearance !== id) cards = personalCards(id);
            appearance = id;
            syncCollections(id, shop);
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
