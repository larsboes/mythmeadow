import { readWardrobe } from "../../../domain/characters";
import type { Heading } from "./heading";
import { castStudy, type StudyName } from "../avatar/avatar-cast";

/** Fixed stage costumes. Keep the illustrated wardrobe for disabled fits and missing sheets. */
export const villagers = {
    iona: { fit: "mei-in-mira-festival", coat: 1, hair: 1, skin: 6, name: "Iona", appearance: 5, heading: 0, size: 70,
        style: readWardrobe({ top: 7, coat: 7, outerwear: 2, outerDye: 3, hair: 8, hairStyle: 10,
            headwear: 5, hatDye: 4, eyewear: 1, earrings: 2, face: 1, footwear: 1 }) },
    ellis: { fit: "rowan-linen", coat: 5, hair: 2, skin: 4, name: "Ellis Vale", appearance: 0, heading: 1, size: 70,
        style: readWardrobe({ top: 8, coat: 5, hairStyle: 4, headwear: 4, hatDye: 4, face: 2,
            marks: 3, brows: 3, footwear: 2, trousers: 1 }) },
    vera: { fit: "kit-chic", coat: 6, hair: 6, skin: 2, name: "Vera Ash", appearance: 3, heading: 1, size: 68,
        style: readWardrobe({ top: 7, coat: 6, hair: 6, hairStyle: 3, headwear: 1, face: 2,
            bottom: 1, earrings: 1, eyewear: 1, neckwear: 2, footwear: 1 }) },
    nessa: { fit: "mira-in-kit-harbour", coat: 9, hair: 8, skin: 7, name: "Nessa", appearance: 2, heading: 0, size: 69,
        style: readWardrobe({ top: 14, coat: 2, hair: 8, hairStyle: 12, headwear: 3, hatDye: 2,
            marks: 1, outerwear: 1, outerDye: 2, footwear: 5, bag: 2 }) },
    alder: { fit: "ren-orchard", coat: 10, hair: 7, skin: 3, name: "Alder", appearance: 4, heading: 1, size: 70,
        style: readWardrobe({ top: 16, coat: 4, hair: 7, hairStyle: 9, headwear: 1, face: 2,
            marks: 3, brows: 3, neckwear: 1, footwear: 6, bag: 2 }) },
} as const satisfies Record<string, { fit: StudyName; coat: number; hair: number; skin: number;
    name: string; appearance: number; heading: Heading; size: number; style: ReturnType<typeof readWardrobe> }>;

export type Villager = keyof typeof villagers;
export const villagerOrder = Object.keys(villagers) as Villager[];

/** Dress the same figure as the illustrated fallback. Use only dyes the fitted cut accepts. */
export function villagerStyle(role: Villager) {
    const { fit, coat, hair, skin } = villagers[role];
    const style = readWardrobe({ coat, hair, skin });
    castStudy(fit)!.dress(style);
    return style;
}
