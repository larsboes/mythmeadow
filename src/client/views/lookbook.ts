import {
    characters, offeredClothes, collectionHair, collectionName, collectionWardrobe, lookFields, shopFields, styleCollections,
    wardrobe, wardrobeFields, type StyleShop, type Wardrobe, type WardrobeField,
} from "../../domain/characters";
import { fabricChoices } from "../render/avatar/avatar-fabrics";
import { blowout, nordicLook } from "../render/avatar/avatar-nordic";
import { offeredCast, offeredCollection, castEnabled, castStudy, fittedLook, signatureWardrobe } from "../render/avatar/avatar-cast";
import { playChime } from "../audio";
import { collectionArt, loadStudioSheet, studioArt } from "./outfit-art";
import { steps } from "../../domain/tailoring";
import { btn, el, setPressed, setText } from "../ui/dom";

import type { TryOn } from "./wardrobe-preview";
import { mountRack, type Hanger } from "./outfit-rack";
import { mountOutfitRail } from "./outfit-rail";
import { lookCopy } from "./studio";

/** Card order matches both the illustrated sheet and the fitted cards. */
export const outfits = [
    { name: "Signature", collection: undefined, ease: 0, sleeve: 0 },
    { name: "Chic", collection: styleCollections[0], ease: -2, sleeve: 1 },
    { name: "Légère", collection: styleCollections[3], ease: 2, sleeve: -2 },
] as const;

/** Kit’s fitted waistcoat has a removable cap instead of a second card. */
export function outfitsFor(character: string) {
    return outfits.filter(card => !card.collection || offeredCollection(character, card.collection));
}

/** Start from this character’s own clothes and haircut, with the card’s fit. */
export function cardLook(appearance: number, { collection, ease, sleeve }: typeof outfits[number]) {
    const character = characters[appearance]!.name;
    const fresh = signatureWardrobe(appearance);
    const preset = collection ? collectionWardrobe(collection, appearance) : fresh;
    const key = castEnabled(character) && fittedLook(character, preset);
    // Fitted cards use the garment's own colors, not the illustrated collection's dye.
    if (key) castStudy(key)!.dress(fresh);
    const look = key ? fresh : preset;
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
function mountCollections(root: HTMLElement, style: Wardrobe, onChange: () => void, tryOn: TryOn) {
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
        const apply = (style: Wardrobe) => {
            if (shop !== "salon") {
                if (!shop) style.fabricVariant = 0;
                const outfit: Partial<Wardrobe> = {
                    outerwear: 0, outerDye: 0, bottom: 0, onePiece: 0,
                    shoeDye: 0, hatDye: 0, eyewear: 0, earrings: 0, neckwear: 0, bag: 0, marks: 0,
                    ...offeredClothes(collection, selectedLook),
                };
                for (const field of fields) {
                    if (field === "footwear" && style.independentShoes) continue;
                    style[field] = outfit[field] ?? style[field];
                }
            }
            if (shop !== "tailor" && !style.independentHair) Object.assign(style, collectionHair(collection, selectedLook));
        };
        const button = btn([label], () => {
            apply(style);
            void playChime("soft");
            onChange();
        });
        presets.append(tryOn(button, apply));
        return { button, label, collection };
    });

    return (appearance: number, kind?: StyleShop) => {
        selectedLook = appearance;
        shop = kind;
        fields = shop ? shopFields[shop] : wardrobeFields;
        collectionButtons.forEach(({ button, label, collection }, column) => {
            button.hidden = !offeredCollection(characters[appearance]!.name, collection);
            if (button.hidden) return;
            if (pictured !== selectedLook) {
                button.replaceChildren(collectionArt(selectedLook, column), label);
                setText(label, collectionName(collection, selectedLook));
            }
            const outfit = {
                ...(shop !== "salon" ? offeredClothes(collection, selectedLook) : {}),
                ...(shop !== "tailor" && !style.independentHair ? collectionHair(collection, selectedLook) : {}),
            };
            const selected = Object.entries(outfit).every(([field, value]) =>
                !fields.includes(field as WardrobeField) || (field === "footwear" && style.independentShoes) || style[field as WardrobeField] === value);
            setPressed(button, selected);
        });
        pictured = selectedLook;
    };
}

/** Pair a garment cut and haircut without changing the face, hair dye or body measurements. */
export function mountLookbook(root: HTMLElement, style: Wardrobe, onChange: () => void, tryOn: TryOn) {
    const panel = root.querySelector<HTMLElement>(".lookbook")!;
    const syncCollections = mountCollections(root, style, onChange, tryOn);
    const edits = panel.querySelector<HTMLElement>(".edits")!;
    const pairs = panel.querySelector<HTMLElement>(".palette-pairs")!;
    const items = wardrobeFields.filter(key => !["face", "skin", "hair", "eyes", "marks", "brows"].includes(key));
    let appearance = 0;
    const syncRack = mountRack(root, tryOn);
    let hangers: Hanger[] = [];
    let cards: (() => void)[] = [];
    function personalCards(id: number) {
        const character = characters[id]!;
        hangers = [];
        edits.replaceChildren();
        const fitted = castEnabled(character.name);
        if (fitted) void loadStudioSheet(root, character.name).catch(error =>
            console.warn(`Could not load ${character.name}’s outfit pictures`, error));
        const featured = new Set<string>();
        const primary = outfitsFor(character.name).map((preset, i) => {
            const look = cardLook(id, preset);
            const key = fitted && fittedLook(character.name, look);
            if (key) featured.add(key);
            const caption = key ? lookCopy[key].label : preset.collection ? collectionName(preset.collection, id) : character.role;
            const image = key ? studioArt(key) : el("span", { className: "outfit-art" });
            if (!key) {
                image.style.backgroundPositionX = `${i * 100 / (outfits.length - 1)}%`;
                image.style.backgroundPositionY = `${id * 100 / (characters.length - 1)}%`;
            }
            const study = key ? castStudy(key) : undefined;
            const apply = (style: Wardrobe) => {
                // Use the Studio cut so compatible accessories, dyes and explicit shoes survive.
                if (study) {
                    if (!study.fits(style)) study.dress(style);
                }
                else for (const field of items) {
                    if (field === "hairStyle" && style.independentHair || field === "footwear" && style.independentShoes) continue;
                    style[field] = look[field];
                }
                style.ease = look.ease;
                style.sleeve = look.sleeve;
            };
            const wear = () => { apply(style); onChange(); };
            const selected = () => study ? study.fits(style) : items.every(field =>
                (field === "hairStyle" && style.independentHair) || (field === "footwear" && style.independentShoes) || style[field] === look[field]);
            const card = btn([image, el("small", { text: preset.name }), el("strong", { text: caption })], wear);
            edits.append(tryOn(card, apply));
            const column = preset.collection ? styleCollections.indexOf(preset.collection) : styleCollections.length;
            hangers.push({ label: key ? lookCopy[key].label : preset.name,
                image: key ? image : collectionArt(id, column), wear, apply, selected });
            return () => setPressed(card, selected());
        });
        if (!fitted) return primary;
        for (const row of offeredCast) {
            if (row.character !== character.name || featured.has(row.key)) continue;
            const label = lookCopy[row.key].label;
            const image = studioArt(row.key);
            const wear = () => { if (!row.fits(style)) row.dress(style); onChange(); };
            const selected = () => row.fits(style);
            const card = btn([image, el("strong", { text: label })], wear);
            const apply = (draft: Wardrobe) => { if (!row.fits(draft)) row.dress(draft); };
            hangers.push({ label, image, wear, apply, selected });
            edits.append(tryOn(card, apply));
            primary.push(() => setPressed(card, selected()));
        }
        return primary;
    }
    const fabrics = el("div", { className: "studio-choices" });
    fabrics.setAttribute("role", "group");
    fabrics.setAttribute("aria-label", "Fabric variants");
    let shown: string | undefined;
    function syncFabrics(key: ReturnType<typeof fittedLook>) {
        if (shown !== key) {
            shown = key;
            const options = key && fabricChoices(castStudy(key)!);
            fabrics.replaceChildren(...(options ?? []).map(({ study, index }) => {
                const name = study.key.endsWith("-chic") ? study.character + " · Autumn" : lookCopy[study.key].label;
                const change = (draft: Wardrobe) => { draft.fabricVariant = index; };
                const button = btn(name, () => { change(style); onChange(); });
                button.value = String(index);
                return tryOn(button, change);
            }));
        }
        fabrics.hidden = !fabrics.childElementCount;
        for (const button of fabrics.querySelectorAll("button")) setPressed(button, Number(button.value) === style.fabricVariant);
    }
    const textures = el("div", { className: "studio-choices" });
    textures.setAttribute("role", "group");
    textures.setAttribute("aria-label", "Nordic hairstyle");
    const toggleCap = (copy: Wardrobe) => { copy.headwear = copy.headwear ? 0 : 1; };
    const cap = btn("Cap", () => {
        toggleCap(style);
        onChange();
    });
    tryOn(cap, toggleCap);
    const details = el("div", { className: "look-options" }, cap, textures);
    edits.before(fabrics, details);
    const syncRail = mountOutfitRail(root, style, onChange);
    const textureButtons = [["Straight", blowout], ["Curly", 0]] as const;
    const haircuts = textureButtons.map(([name, hairStyle]) => {
        const button = btn(name, () => {
            style.independentHair = 0;
            style.hairStyle = hairStyle;
            onChange();
        });
        textures.append(tryOn(button, copy => Object.assign(copy, { independentHair: 0, hairStyle })));
        return () => setPressed(button, !style.independentHair && style.hairStyle === hairStyle);
    });
    const chips = palettes.map(({ name, hair, skin }) => {
        const sample = el("span");
        const button = btn([sample, el("span", { text: name })], () => {
            Object.assign(style, { hair, skin });
            onChange();
        });
        pairs.append(tryOn(button, copy => Object.assign(copy, { hair, skin })));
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
        sync(id: number, shop?: StyleShop, mirror = false) {
            if (!cards.length || appearance !== id) cards = personalCards(id);
            appearance = id;
            syncRack(hangers, !shop && !mirror);
            syncCollections(id, shop);
            syncRail(hangers, id, !shop && !mirror);
            const character = characters[id]!.name;
            const key = castEnabled(character) && fittedLook(character, style);
            syncFabrics(key || undefined);
            cap.hidden = key !== "kit-survey";
            setText(cap, style.headwear ? "Put on cap" : "Take off cap");
            textures.hidden = !key || !nordicLook(style) || !("smooth" in castStudy(key)!.pieces);
            details.hidden = cap.hidden && textures.hidden;
            for (const update of [...cards, ...haircuts, ...chips]) update();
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
    root.addEventListener("keydown", event => {
        if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "z") return;
        if (event.target instanceof HTMLInputElement && event.target.type !== "range") return;
        event.preventDefault();
        (event.shiftKey ? redo : undo).click();
    });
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
