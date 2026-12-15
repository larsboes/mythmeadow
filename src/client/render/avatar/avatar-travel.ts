import { defaultWardrobe, shoeChoice, wardrobe, type Wardrobe } from "../../../domain/characters";

/** The saved top owns each travel cut. Unsupported combinations use the nearest illustrated outfit. */
export const travelLooks = [
    { key: "mira-creekside", label: "Creekside", overlay: 7 },
    { key: "mira-ferry", label: "Ferry Day", overlay: 11 },
    { key: "mira-wayfarer", label: "Wayfarer", overlay: 6 },
] as const;

export const travelLook = (style: Wardrobe) => travelLooks.find(row => wardrobe.top[style.top] === row.label);

/** These fitted trips use the signature haircut, not Mira’s interchangeable footwear. */
export const excursions = [
    { key: "mei-gallery", label: "Gallery Day", overlay: 6, sneakers: false },
    { key: "kit-harbour", label: "Harbour Walk", overlay: 7, sneakers: true },
    { key: "jun-coast", label: "Coastal Express", overlay: 7, sneakers: true },
    { key: "ren-sunday", label: "Sunday Social", overlay: 9, sneakers: true },
    { key: "rowan-linen", label: "Cider Terrace", overlay: 15, sneakers: true },
] as const;

export const excursionLook = (style: Wardrobe) => excursions.find(row => wardrobe.top[style.top] === row.label);

/** An explicit pair overrides the sole of the outfit. */
export function wearsSneakers(style: Wardrobe) {
    const pair = shoeChoice(style.footwear);
    return pair ? pair.key === "sneakers" : !!(travelLook(style) || excursionLook(style)?.sneakers);
}

/** Match the cut against its own shoe slot, and retain an explicit pair across Studio changes. */
export function miraCut(fits: (style: Wardrobe) => boolean, dress: (style: Wardrobe) => void) {
    const original = { ...defaultWardrobe };
    dress(original);
    return {
        fits(style: Wardrobe) {
            return fits(shoeChoice(style.footwear)
                ? { ...style, footwear: original.footwear } : style);
        },
        dress(style: Wardrobe) {
            const { footwear } = style;
            dress(style);
            if (shoeChoice(footwear)) style.footwear = footwear;
        },
    };
}
