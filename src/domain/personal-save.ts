import { DISHES } from "./dishes";
import { xpFields } from "./progression";
import { addPacked, isValidBag, CHARM_SLOTS, POUCH_CAP, SEED_SLOTS } from "./valley-items";
import { willowVisitBits } from "./willowbank-visits";

/**
 * The personal profile's field order. Saves store these values by position, so append new fields
 * at the end and never reorder or remove one. `dishes` is the legacy tart count, now read only
 * for migration. All cooked dishes go in `dishBag`. Active boosts are room-only.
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
        isValidBag(dishes, DISHES.length);
}

/** Store a profile in `personalFields` order; the legacy counter always writes as zero. */
export function encodePersonal(progress: Omit<PersonalProgress, "dishes">): number[] {
    return personalFields.map((field) => field === "dishes" ? 0 : progress[field]);
}

/** Fold the old tart counter into slot 0 under the packed pouch's normal per-slot cap. */
export function restoreDishBag(saved: Partial<Pick<PersonalProgress, "dishBag" | "dishes">>) {
    return addPacked(saved.dishBag ?? 0, 0, saved.dishes ?? 0);
}

/** Read a validated profile by name. Fields a shorter, older profile lacks are absent. */
export function decodePersonal(values: readonly number[]): Partial<PersonalProgress> {
    return Object.fromEntries(personalFields.flatMap((field, index) =>
        values[index] === undefined ? [] : [[field, values[index]]])) as Partial<PersonalProgress>;
}
