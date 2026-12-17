import { characters, chooseWardrobeItem, collectionName, lookOptions, shoeChoice, styleCollections, wardrobe, type Wardrobe, type WardrobeField } from "../../domain/characters";
import { castEnabled, castStudy, chooseHairstyle, fittedLook, offeredCollection, sharedCast } from "../render/avatar/avatar-cast";
import { haircutName } from "../render/avatar/avatar-cuts";
import { paintAvatarPortrait } from "../render/avatar/avatar-portraits";
import { drawingCanvas } from "../render/canvas";
import { nordicLooks } from "../render/avatar/avatar-nordic";
import { borrowed, personalTops } from "../render/avatar/avatar-travel";
import type { TryOn } from "./wardrobe-preview";
import { hasDetailArt, itemArt } from "./outfit-art";
import { btn, el, setPressed, setSelectOptions, setText } from "../ui/dom";
import { rovingGroup } from "../ui/roving";

/** Wardrobe tabs in order, most used first. Looks comes before them; Studio and Boutique follow. */
export const WARDROBE_SECTIONS: readonly { name: string; fields: readonly [WardrobeField, string][] }[] = [
    { name: "Clothing", fields: [
        ["top", "Top"], ["coat", "Top dye"], ["outerwear", "Outerwear"], ["outerDye", "Outerwear dye"],
        ["bottom", "Bottoms"], ["trousers", "Bottom dye"], ["onePiece", "One-piece"],
        ["footwear", "Shoes"], ["shoeDye", "Shoe dye"],
    ] },
    { name: "Hair", fields: [["hairStyle", "Hairstyle"], ["hair", "Hair color"]] },
    { name: "Face", fields: [["skin", "Skin tone"], ["eyes", "Eye color"], ["face", "Face shape"], ["brows", "Brows"], ["marks", "Face details"]] },
    { name: "Accessories", fields: [
        ["headwear", "Headwear"], ["hatDye", "Hat dye"], ["eyewear", "Eyewear"], ["earrings", "Earrings"],
        ["neckwear", "Neckwear"], ["bag", "Bag"], ["accessory", "Signature accessory"],
    ] },
];

/** Fields that also show color swatches next to their select. */
const SWATCH_FIELDS: ReadonlySet<WardrobeField> = new Set(["skin", "hair", "eyes", "coat", "outerDye", "shoeDye", "hatDye"]);

/** Each dye sits in the card of the piece it colors. */
const DYE_PIECE: Partial<Record<WardrobeField, WardrobeField>> = {
    coat: "top", outerDye: "outerwear", trousers: "bottom", shoeDye: "footwear", hatDye: "headwear",
};
const PIECE_DYE = Object.fromEntries(Object.entries(DYE_PIECE).map(([dye, piece]) => [piece, dye]));

/**
 * One control per field. A field with pictures is chosen from its cards: one tab stop, arrow keys inside.
 * Its select stays as the value holder for scripts and tests, hidden from sight and assistive technology.
 * Colors get a palette beside their select. Changes write into `style` and call `onChange`.
 */
export function buildWardrobePanels(options: {
    style: Wardrobe;
    tryOn: TryOn;
    price: (field: WardrobeField, index: number) => { price: number } | undefined;
    owned: (field: WardrobeField, index: number) => boolean;
    showShoes: () => void;
    leaveShoes: () => void;
    onChange: () => void;
}) {
    const { style } = options;
    const controls = new Map<WardrobeField, HTMLSelectElement>();
    const swatchGroups = new Map<WardrobeField, HTMLButtonElement[]>();
    const prices: ((appearance: number) => void)[] = [];
    const pictures = new Map<WardrobeField, HTMLButtonElement[]>();
    const strips: ReturnType<typeof rovingGroup>[] = [];
    let pictured: number | undefined;
    const faces = lookOptions.facePreset.map((name, index) => {
        const art = index ? drawingCanvas(128, 115) : undefined;
        if (art) paintAvatarPortrait(art.context, index - 1);
        const icon = art?.canvas ?? el("span", { text: "↺" });
        icon.classList.add("outfit-default");
        icon.setAttribute("aria-hidden", "true");
        const apply = (draft: Wardrobe) => { draft.facePreset = index; };
        return options.tryOn(btn([icon, el("span", { text: name })], () => {
            apply(style);
            options.onChange();
        }), apply);
    });
    const apply = (draft: Wardrobe, field: WardrobeField, index: number) => {
        if (field === "hairStyle" && pictured !== undefined) chooseHairstyle(pictured, draft, index);
        else if (field === "footwear" && !index && pictured !== undefined) {
            const key = fittedLook(characters[pictured]!.name, draft);
            draft.footwear = key ? castStudy(key)!.outfitShoes : 0;
            draft.independentShoes = 0;
        } else chooseWardrobeItem(draft, field, index);
    };
    const choose = (field: WardrobeField, index: number) => {
        apply(style, field, index);
        if (field === "footwear") options.showShoes();
        else if (field !== "shoeDye") options.leaveShoes();
        options.onChange();
    };

    /** Explain which model is in the mirror without changing the saved draft. */
    const fitNotes: HTMLElement[] = [];
    const panels = WARDROBE_SECTIONS.map(({ name: section, fields }) => {
        const panel = el("div", { className: `style-panel ${section.toLowerCase()}-panel` });
        const clothing = section === "Clothing";
        const jumps = el("div", { className: "piece-jumps" });
        if (clothing) {
            jumps.setAttribute("role", "group");
            jumps.setAttribute("aria-label", "Find clothing");
            panel.append(jumps);
        }
        if (section === "Face") {
            const shelf = el("div", { className: "item-shelf compact" }, ...faces);
            shelf.setAttribute("role", "group");
            shelf.setAttribute("aria-label", "Face preset");
            strips.push(rovingGroup(shelf));
            panel.append(el("div", { className: "style-field visual-picker" },
                el("span", { className: "field-name", text: "Face preset" }), shelf));
        }
        if (clothing || section === "Accessories" || section === "Face" || section === "Hair") {
            const note = el("p", { className: "piece-note" });
            note.setAttribute("role", "status");
            fitNotes.push(note);
            panel.append(note);
        }
        const cards = new Map<WardrobeField, HTMLElement>();
        for (const [field, name] of fields) {
            const piece = DYE_PIECE[field];
            const card = piece && cards.get(piece);
            const row = el("div", { className: card ? "style-field dye-row" : "style-field" });
            if (!card && (clothing || field in PIECE_DYE)) {
                row.classList.add("piece-card");
                cards.set(field, row);
            }
            const hasPictures = field === "hairStyle" || hasDetailArt(field);
            const control = document.createElement("select");
            control.id = `style-${field}`;
            const label = hasPictures ? el("span", { className: "field-name", text: name }) : el("label", { text: name });
            label.id = control.id + "-name";
            const list = wardrobe[field];
            setSelectOptions(control, list.map((entry, index) => {
                const baseLabel = field === "hairStyle" && !index ? "Outfit hair" :
                    field === "footwear" && !index ? "Outfit shoes" : typeof entry === "string" ? entry : entry.name;
                const info = options.price(field, index);
                if (info || field === "hairStyle" && index) prices.push(appearance => {
                    const label = field === "hairStyle" ? haircutName(appearance, index) : baseLabel;
                    const caption = !info || options.owned(field, index) ? label : `${label} (${info.price}c)`;
                    setText(control.options[index]!, caption);
                    const button = pictures.get(field)?.[index];
                    if (button) setText(button.lastElementChild as HTMLElement, caption);
                });
                return { label: baseLabel };
            }));
            control.onchange = () => choose(field, Number(control.value));
            controls.set(field, control);
            if (label instanceof HTMLLabelElement) label.htmlFor = control.id;
            else {
                control.classList.add("visually-hidden");
                control.tabIndex = -1;
                control.setAttribute("aria-hidden", "true");
            }
            row.append(label, control);
            const separate = field === "bottom" || field === "outerwear" || field === "onePiece";
            if (clothing && (separate || field === "top" || field === "footwear")) {
                const jump = btn(field === "outerwear" ? "Layers" : name, () => {
                    const shelf = row.querySelector<HTMLElement>(".item-shelf");
                    const current = shelf?.querySelector<HTMLButtonElement>('button[tabindex="0"]') ?? control;
                    current.focus({ preventScroll: true });
                    // Scroll the list, not the page. The mirror must stay in view.
                    const content = panel.closest<HTMLElement>(".wardrobe-content")!;
                    if (content.scrollHeight > content.clientHeight) {
                        content.scrollTop += row.getBoundingClientRect().top - content.getBoundingClientRect().top - jumps.offsetHeight;
                    } else row.scrollIntoView({ block: "start" });
                    if (field === "footwear") options.showShoes();
                    else options.leaveShoes();
                });
                jump.setAttribute("aria-label", "Find " + jump.textContent!.toLowerCase());
                jump.setAttribute("aria-controls", control.id + "-cards");
                jumps.append(jump);
            }
            if (hasPictures) {
                const shelf = el("div", { className: "item-shelf" });
                shelf.id = control.id + "-cards";
                const buttons = list.map((_, index) => {
                    const caption = el("span", { text: control.options[index]!.label });
                    // Slot zero follows the outfit. Fixed pictures can contradict the mirror.
                    // Pictures that follow the wearer are drawn by `sync`, which knows the character.
                    const art = (field === "footwear" || field === "bottom") && !index ? el("span", { className: "outfit-default", text: "↺" })
                        : el("span");
                    art.setAttribute("aria-hidden", "true");
                    return options.tryOn(btn([art, caption], () => choose(field, index)), copy => apply(copy, field, index));
                });
                // Keep the index table intact. Put the three interchangeable pairs first in the shelf.
                const indices = [...buttons.keys()];
                if (field === "footwear") {
                    const order = (i: number) => !i ? 0 : shoeChoice(i) ? 1 : 2;
                    indices.sort((a, b) => order(a) - order(b));
                }
                for (const index of indices) shelf.append(buttons[index]!);
                shelf.setAttribute("role", "group");
                shelf.setAttribute("aria-labelledby", label.id);
                pictures.set(field, buttons);
                strips.push(rovingGroup(shelf));
                // Separates and accessories are short lists: compact cards that wrap.
                if (field !== "hairStyle" && field !== "footwear") shelf.classList.add("compact");
                row.classList.add("visual-picker");
                row.append(shelf);
            }
            if (SWATCH_FIELDS.has(field)) {
                const buttons = list.map((entry, index) => {
                    const swatch = btn("", () => choose(field, index),
                        { className: "swatch", title: typeof entry === "string" ? entry : entry.name });
                    const color = typeof entry === "string" ? "" : entry.color;
                    // The color is catalog data, not layout, so it stays on the element.
                    if (color) swatch.style.backgroundColor = color;
                    swatch.setAttribute("aria-label", `${name}: ${swatch.title}`);
                    setPressed(swatch, style[field] === index);
                    return options.tryOn(swatch, copy => apply(copy, field, index));
                });
                swatchGroups.set(field, buttons);
                // One row that scrolls sideways, so a long palette never pushes the next piece away.
                const colors = el("div", { className: "swatches" }, ...buttons);
                colors.id = control.id + "-colors";
                colors.setAttribute("role", "group");
                colors.setAttribute("aria-label", name);
                strips.push(rovingGroup(colors));
                row.classList.add("color-picker");
                row.append(colors);
            }
            (card ?? panel).append(row);
        }
        return panel;
    });

    /** Bring each palette's current color into its row. Call after a hidden tab appears. */
    const reveal = () => strips.forEach(strip => strip.sync());
    return {
        panels,
        reveal,
        pick(field: WardrobeField) {
            const choices = Array.from(controls.get(field)!.options).filter(option => !option.hidden);
            return Number(choices[Math.floor(Math.random() * choices.length)]!.value);
        },
        /** Show the current `style` in every select and swatch. */
        sync(appearance: number) {
            const character = characters[appearance]!.name;
            const fitted = castEnabled(character);
            prices.forEach(update => update(appearance));
            controls.forEach((control, field) => {
                control.value = String(style[field]);
            });
            faces.forEach((button, index) => setPressed(button, style.facePreset === index));
            const personal = styleCollections[3];
            const personalOption = controls.get("top")!.options[personal.clothes.top]!;
            setText(personalOption, collectionName(personal, appearance));
            personalOption.hidden = !personalOption.selected && !offeredCollection(character, personal);
            for (const cut of [...personalTops, ...nordicLooks]) {
                const index = "top" in cut ? cut.top : wardrobe.top.indexOf(cut.label);
                const option = controls.get("top")!.options[index]!;
                const native = !(cut.key in borrowed) && (castStudy(cut.key)?.character === character ||
                    "legacy" in cut && castStudy(cut.legacy)?.character === character);
                const shared = sharedCast.some(row => row.character === character && row.top === index);
                option.hidden = !option.selected && !(fitted && (native || shared));
            }
            const cut = fitted && fittedLook(character, style);
            // Every fitted look covers its whole figure, so the note matters only when this mix has none.
            const note = fitted && !cut
                ? "This mix uses the illustrated model. Choose a fitted outfit in Looks to see the selected face and exact haircut."
                : "";
            fitNotes.forEach(element => setText(element, note));
            const paired = !style.independentHair && cut;
            const outfitShoes = cut && !style.independentShoes && castStudy(cut)?.outfitShoes === style.footwear;
            pictures.forEach((buttons, field) => buttons.forEach((button, index) => {
                const art = button.firstElementChild!;
                if (pictured !== appearance && !art.classList.contains("outfit-default")) {
                    const fresh = itemArt(field, index, appearance);
                    fresh.setAttribute("aria-hidden", "true");
                    art.replaceWith(fresh);
                }
                button.hidden = controls.get(field)!.options[index]!.hidden;
                const selected = field === "hairStyle" && paired || field === "footwear" && outfitShoes ? 0 : style[field];
                setPressed(button, !(style.onePiece && field === "bottom") && selected === index);
            }));
            pictured = appearance;
            swatchGroups.forEach((buttons, field) => {
                buttons.forEach((button, index) => setPressed(button, style[field] === index));
            });
            reveal();
        },
    };
}
