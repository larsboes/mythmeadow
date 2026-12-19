import { readWardrobe } from "../../domain/characters";
import type { Heading } from "../render/avatar/heading";
import { castStudy, type StudyName } from "../render/avatar/avatar-cast";

/** Fixed stage costumes: a fitted cast look and the dyes it accepts. */
export const villagers = {
    iona: { fit: "mei-in-mira-festival", coat: 1, hair: 1, skin: 6, name: "Iona", appearance: 5, heading: 0, size: 70 },
    ellis: { fit: "rowan-linen", coat: 5, hair: 2, skin: 4, name: "Ellis Vale", appearance: 0, heading: 1, size: 70 },
    vera: { fit: "kit-chic", coat: 6, hair: 6, skin: 2, name: "Vera Ash", appearance: 3, heading: 1, size: 68 },
    nessa: { fit: "mira-in-kit-harbour", coat: 9, hair: 8, skin: 7, name: "Nessa", appearance: 2, heading: 0, size: 69 },
    alder: { fit: "ren-orchard", coat: 10, hair: 7, skin: 3, name: "Alder", appearance: 4, heading: 1, size: 70 },
} as const satisfies Record<string, { fit: StudyName; coat: number; hair: number; skin: number;
    name: string; appearance: number; heading: Heading; size: number }>;

export type Villager = keyof typeof villagers;
export const villagerOrder = Object.keys(villagers) as Villager[];

/** Dress the villager in the fitted costume with its dyes. */
export function villagerStyle(role: Villager) {
    const { fit, coat, hair, skin } = villagers[role];
    const style = readWardrobe({ coat, hair, skin });
    castStudy(fit)!.dress(style);
    return style;
}
