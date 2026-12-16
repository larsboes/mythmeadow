import { characters, chooseWardrobeItem, deferredJewelry, shoeChoice, styleCollections, wardrobe, type Wardrobe, type WardrobeField } from "../../domain/characters";
import { castEnabled, castStudy, chooseHairstyle, fittedLook, sharedCast } from "../render/avatar/avatar-cast";
import { nordicLooks } from "../render/avatar/avatar-nordic";
import { borrowed, personalTops } from "../render/avatar/avatar-travel";
import type { TryOn } from "./wardrobe-preview";
import { hasDetailArt, itemArt } from "./outfit-art";
import { btn, el, setPressed, setSelectOptions, setText } from "../ui/dom";

/** Wardrobe tabs in order. The Boutique tab follows them. */
export const WARDROBE_SECTIONS: readonly { name: string; fields: readonly [WardrobeField, string][] }[] = [
    { name: "Face", fields: [["skin", "Skin tone"], ["face", "Face shape"], ["eyes", "Eye color"], ["brows", "Brows"], ["marks", "Face details"]] },
    { name: "Hair", fields: [["hairStyle", "Hairstyle"], ["hair", "Hair color"]] },
    { name: "Clothing", fields: [
        ["top", "Top"], ["coat", "Top dye"], ["outerwear", "Outerwear"], ["outerDye", "Outerwear dye"],
        ["bottom", "Bottoms"], ["trousers", "Bottom dye"], ["onePiece", "One-piece"],
        ["footwear", "Shoes"], ["shoeDye", "Shoe dye"],
    ] },
    { name: "Accessories", fields: [
        ["headwear", "Headwear"], ["hatDye", "Hat dye"], ["eyewear", "Eyewear"], ["earrings", "Earrings"],
        ["neckwear", "Neckwear"], ["bag", "Bag"], ["accessory", "Signature accessory"],
    ] },
];

/** Fields that also show color swatches next to their select. */
const SWATCH_FIELDS: ReadonlySet<WardrobeField> = new Set(["skin", "hair", "eyes", "coat", "outerDye", "shoeDye", "hatDye"]);

/** One select per field, plus swatches for colors. Changes write into `style` and call `onChange`. */
export function buildWardrobePanels(options: {
    style: Wardrobe;
    tryOn: TryOn;
    price: (field: WardrobeField, index: number) => { price: number } | undefined;
    owned: (field: WardrobeField, index: number) => boolean;
    showShoes: () => void;
    onChange: () => void;
}) {
    const { style } = options;
    const controls = new Map<WardrobeField, HTMLSelectElement>();
    const swatchGroups = new Map<WardrobeField, HTMLButtonElement[]>();
    const prices: (() => void)[] = [];
    const pictures = new Map<WardrobeField, HTMLButtonElement[]>();
    let pictured: number | undefined;
    const apply = (draft: Wardrobe, field: WardrobeField, index: number) => {
        if (field === "hairStyle" && pictured !== undefined) chooseHairstyle(pictured, draft, index);
        else chooseWardrobeItem(draft, field, index);
    };
    const choose = (field: WardrobeField, index: number) => {
        apply(style, field, index);
        if (field === "footwear") options.showShoes();
        options.onChange();
    };

    const fabricNote = el("small", { className: "piece-note" });
    const panels = WARDROBE_SECTIONS.map(({ name: section, fields }) => {
        const panel = el("div", { className: "style-panel" });
        if (section === "Clothing") panel.append(fabricNote);
        for (const [field, name] of fields) {
            const row = el("div", { className: "style-field" });
            const label = el("label", { text: name });
            const control = document.createElement("select");
            control.id = `style-${field}`;
            const list = wardrobe[field];
            setSelectOptions(control, list.map((entry, index) => {
                const baseLabel = field === "hairStyle" && !index ? "Outfit hair" : typeof entry === "string" ? entry : entry.name;
                const info = options.price(field, index);
                if (info) prices.push(() => {
                    const caption = options.owned(field, index) ? baseLabel : `${baseLabel} (${info.price}c)`;
                    setText(control.options[index]!, caption);
                    const button = pictures.get(field)?.[index];
                    if (button) setText(button.lastElementChild as HTMLElement, caption);
                });
                return {
                    label: baseLabel,
                    id: field === "top" && index === styleCollections[3].clothes.top ? "personal-outfit" : undefined,
                };
            }));
            for (const option of control.options) option.hidden = deferredJewelry(field, Number(option.value));
            control.onchange = () => choose(field, Number(control.value));
            controls.set(field, control);
            label.htmlFor = control.id;
            row.append(label, control);
            const separate = field === "bottom" || field === "outerwear" || field === "onePiece";
            if (separate || field === "hairStyle" || hasDetailArt(field)) {
                const shelf = el("div", { className: "item-shelf" });
                const buttons = list.map((_, index) => {
                    const caption = el("span", { text: control.options[index]!.label });
                    const parts = separate ? [caption] : [field === "hairStyle" ? el("span") : itemArt(field, index), caption];
                    return options.tryOn(btn(parts, () => choose(field, index)), copy => apply(copy, field, index));
                });
                shelf.append(...buttons);
                shelf.setAttribute("role", "group");
                shelf.setAttribute("aria-label", name);
                pictures.set(field, buttons);
                if (separate || field === "hairStyle" || field === "footwear") {
                    if (separate) shelf.classList.add("separates");
                    row.classList.add("visual-picker");
                    row.append(shelf);
                } else {
                    row.append(el("details", {}, el("summary", { text: "Pictures" }), shelf));
                }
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
                row.append(el("div", { className: "swatches" }, ...buttons));
            }
            panel.append(row);
        }
        return panel;
    });

    return {
        panels,
        pick(field: WardrobeField) {
            const choices = Array.from(controls.get(field)!.options).filter(option => !option.hidden);
            return Number(choices[Math.floor(Math.random() * choices.length)]!.value);
        },
        /** Show the current `style` in every select and swatch. */
        sync(appearance: number) {
            const character = characters[appearance]!.name;
            const fitted = castEnabled(character);
            prices.forEach(update => update());
            controls.forEach((control, field) => {
                control.value = String(style[field]);
                if (field === "earrings") control.parentElement!.hidden = !style.earrings;
            });
            for (const option of controls.get("footwear")!.options) {
                if (shoeChoice(Number(option.value))) option.hidden = !fitted && !option.selected;
            }
            for (const cut of [...personalTops, ...nordicLooks]) {
                const index = "top" in cut ? cut.top : wardrobe.top.indexOf(cut.label);
                const option = controls.get("top")!.options[index]!;
                const native = !(cut.key in borrowed) && castStudy(cut.key)?.character === character;
                const shared = sharedCast.some(row => row.character === character && row.top === index);
                option.hidden = !option.selected && !(fitted && (native || shared));
            }
            const cut = fitted && fittedLook(character, style);
            setText(fabricNote, cut ? "Fitted outfit · Mixing separate pieces can switch to the illustrated model."
                : "Illustrated mix · The mirror shows how these pieces fit together.");
            const paired = !style.independentHair && cut;
            pictures.forEach((buttons, field) => buttons.forEach((button, index) => {
                if (field === "hairStyle" && pictured !== appearance) {
                    button.firstElementChild!.replaceWith(itemArt(field, index, appearance));
                }
                button.hidden = controls.get(field)!.options[index]!.hidden;
                const selected = field === "hairStyle" && paired ? 0 : style[field];
                setPressed(button, !(style.onePiece && field === "bottom") && selected === index);
            }));
            pictured = appearance;
            swatchGroups.forEach((buttons, field) => {
                buttons.forEach((button, index) => setPressed(button, style[field] === index));
            });
        },
        /** The top's option for the personal outfit, whose label depends on the character. */
        personalOption: () => controls.get("top")?.options.namedItem("personal-outfit") ?? null,
    };
}
