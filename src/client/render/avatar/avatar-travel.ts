import { defaultWardrobe, shoeChoice, wardrobe, type Wardrobe } from "../../../domain/characters";

/** The saved top owns each travel cut. Unsupported combinations use the nearest illustrated outfit. */
export const travelLooks = [
    { key: "mira-creekside", label: "Creekside", overlay: 7 },
    { key: "mira-ferry", label: "Ferry Day", overlay: 11 },
    { key: "mira-wayfarer", label: "Wayfarer", overlay: 6 },
] as const;

export const travelLook = (style: Wardrobe) => travelLooks.find(row => wardrobe.top[style.top] === row.label);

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
