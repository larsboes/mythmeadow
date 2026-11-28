import { DISH_BAG_SLOTS } from "./dishes";
import { xpFields } from "./progression";
import { isValidBag, CHARM_SLOTS, POUCH_CAP, SEED_SLOTS } from "./valley-items";
import { willowVisitBits } from "./willowbank-visits";

/**
 * The personal profile's field order. Saves store these values by position, so append new fields
 * at the end and never reorder or remove one. `notes` is the memory mask and `dishes` counts
 * Moonberry Tarts; other cooked dishes go in the trailing bag. Active boosts are room-only.
 */
export const personalFields = [
    "crops", "dishes", "rankXp", "steward", "tactician", "explorer", "patron",
    "iona", "ellis", "vera", "coop", "partnerBond", "owned", "partner",
    ...xpFields, "caughtTotal",
    "notes", "wood", "seedBag", "charmBag", "dishBag",
] as const;

export type PersonalField = (typeof personalFields)[number];
export type PersonalProgress = Record<PersonalField, number>;

export const personalBaseLength = personalFields.indexOf("notes");
const goodsLength = personalFields.indexOf("dishBag");

/** Accept legacy profiles without the memory mask, gathered goods, or dish bag. */
export function isPersonalProgress(value: unknown): value is number[] {
    if (!Array.isArray(value) ||
        (value.length !== personalBaseLength && value.length !== personalBaseLength + 1 &&
            value.length !== goodsLength && value.length !== personalFields.length)) return false;
    for (const field of value) {
        if (typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 0xffffffff) return false;
    }
    if (value.length > personalBaseLength && value[personalBaseLength] > willowVisitBits) return false;
    if (value.length < goodsLength) return true;
    const [wood, seeds, charms, dishes = 0] = value.slice(personalBaseLength + 1) as [number, number, number, number?];
    return wood <= POUCH_CAP && isValidBag(seeds, SEED_SLOTS) && isValidBag(charms, CHARM_SLOTS) &&
        isValidBag(dishes, DISH_BAG_SLOTS);
}

/** Store a profile in `personalFields` order. */
export function encodePersonal(progress: PersonalProgress): number[] {
    return personalFields.map((field) => progress[field]);
}

/** Read a validated profile by name. Fields a shorter, older profile lacks are absent. */
export function decodePersonal(values: readonly number[]): Partial<PersonalProgress> {
    return Object.fromEntries(personalFields.flatMap((field, index) =>
        values[index] === undefined ? [] : [[field, values[index]]])) as Partial<PersonalProgress>;
}
