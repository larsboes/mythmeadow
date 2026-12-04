import { chooseWardrobeItem, styleCollections, wardrobe, type Wardrobe, type WardrobeField } from "../../domain/characters";
import { btn, el, setPressed, setSelectOptions } from "../ui/dom";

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
    activeSection: number;
    price: (field: WardrobeField, index: number) => { price: number } | undefined;
    owned: (field: WardrobeField, index: number) => boolean;
    onChange: () => void;
}) {
    const { style } = options;
    const controls = new Map<WardrobeField, HTMLSelectElement>();
    const swatchGroups = new Map<WardrobeField, HTMLButtonElement[]>();
    const choose = (field: WardrobeField, index: number) => {
        chooseWardrobeItem(style, field, index);
        options.onChange();
    };

    const panels = WARDROBE_SECTIONS.map(({ fields }, sectionIndex) => {
        const panel = el("div", { className: "style-panel" });
        panel.hidden = sectionIndex !== options.activeSection;
        for (const [field, name] of fields) {
            const label = el("label", { text: name });
            const control = document.createElement("select");
            control.id = `style-${field}`;
            const list = wardrobe[field];
            setSelectOptions(control, list.map((entry, index) => {
                const baseLabel = typeof entry === "string" ? entry : entry.name;
                const info = options.price(field, index);
                return {
                    label: info && !options.owned(field, index) ? `${baseLabel} (${info.price}c)` : baseLabel,
                    id: field === "top" && index === styleCollections[3].clothes.top ? "personal-outfit" : undefined,
                };
            }));
            control.onchange = () => choose(field, Number(control.value));
            controls.set(field, control);
            label.append(control);
            if (SWATCH_FIELDS.has(field)) {
                const buttons = list.map((entry, index) => {
                    const swatch = btn("", () => choose(field, index),
                        { className: "swatch", title: typeof entry === "string" ? entry : entry.name });
                    const color = typeof entry === "string" ? "" : entry.color;
                    // The color is catalog data, not layout, so it stays on the element.
                    swatch.style.background = color || "linear-gradient(135deg, #e7d9b8, #7e977b)";
                    swatch.setAttribute("aria-label", `${name}: ${swatch.title}`);
                    setPressed(swatch, style[field] === index);
                    return swatch;
                });
                swatchGroups.set(field, buttons);
                label.append(el("div", { className: "swatches" }, ...buttons));
            }
            panel.append(label);
        }
        return panel;
    });

    return {
        panels,
        /** Show the current `style` in every select and swatch. */
        sync() {
            controls.forEach((control, field) => { control.value = String(style[field]); });
            swatchGroups.forEach((buttons, field) => {
                buttons.forEach((button, index) => setPressed(button, style[field] === index));
            });
        },
        /** The top's option for the personal outfit, whose label depends on the character. */
        personalOption: () => controls.get("top")?.options.namedItem("personal-outfit") ?? null,
    };
}
