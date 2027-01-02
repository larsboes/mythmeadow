/** Wear the bottom of one outfit under the top of another (#1). */
import { outfitBottom, shoeChoice, type Wardrobe } from "../../../domain/characters";
import { lower, shownPieces } from "./avatar-bottom";
import { cast, type Study } from "./avatar-cast";
import { fitShoes } from "./avatar-shoes";
import type { FittedMesh } from "./avatar-study";

/** The outfit whose garments a cast row wears. */
const patternOf = (study: Study): string => "pattern" in study ? study.pattern : study.key;

/**
 * The look that lends its bottom: the wearer's own fit of that outfit, and the wardrobe it is worn in. It brings its
 * shoes until the player picks a pair.
 */
export function bottomDonor(study: Study, style: Wardrobe) {
    const bottom = study.separates && outfitBottom(style.bottom);
    if (!bottom) return;
    const donor = cast.find(row => row.character === study.character && patternOf(row) === bottom.outfit);
    if (!donor) throw new Error(`${study.character} has no fit of ${bottom.outfit}`);
    const picked = !!style.footwear && (!!style.independentShoes || study.outfitShoes !== style.footwear);
    const worn = { ...style, bottom: 0, ...(!picked && { footwear: 0, independentShoes: 0 }) };
    donor.dress(worn);
    return { study: donor, style: worn, picked };
}
export type BottomDonor = NonNullable<ReturnType<typeof bottomDonor>>;

/** The look and wardrobe that the shoes belong to. */
export const shodLook = (study: Study, style: Wardrobe): { study: Study; style: Wardrobe } => bottomDonor(study, style) ?? { study, style };

/** The lower half of the outfit that lends its bottom, in its own shoes or the chosen pair. */
export function borrowedBottom({ study, style, picked }: BottomDonor, kit: FittedMesh[], chosen: Wardrobe) {
    const shown = shownPieces(kit, style);
    const shod = picked ? fitShoes(study, shown, shoeChoice(chosen.footwear)?.key ?? chosen) : shown;
    return shod.filter(part => lower.has(part.binding));
}
