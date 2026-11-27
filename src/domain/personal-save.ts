import { xpFields } from "./progression";
import { isValidBag, CHARM_SLOTS, POUCH_CAP, SEED_SLOTS } from "./valley-items";
import { willowVisitBits } from "./willowbank-visits";

/**
 * The personal profile's field order. Saves store these values by position, so append new fields
 * at the end and never reorder or remove one. `notes` is the memory mask; the last three are
 * gathered goods.
 */
export const personalFields = [
    "crops", "dishes", "rankXp", "steward", "tactician", "explorer", "patron",
    "iona", "ellis", "vera", "coop", "partnerBond", "owned", "partner",
    ...xpFields, "caughtTotal",
    "notes", "wood", "seedBag", "charmBag",
] as const;

export type PersonalField = (typeof personalFields)[number];
export type PersonalProgress = Record<PersonalField, number>;

export const personalBaseLength = personalFields.indexOf("notes");
/** Optional trailing fields: the memory mask, then wood, the seed bag, and the charm bag. */
const extrasLength = personalFields.length;

/**
 * A trailing memory mask is optional; old profiles keep the same first 21 fields. Profiles that
 * carry gathered goods append wood, the seed bag, and the charm bag after the mask.
 */
export function isPersonalProgress(value: unknown): value is number[] {
    if (!Array.isArray(value) ||
        (value.length !== personalBaseLength && value.length !== personalBaseLength + 1 && value.length !== extrasLength)) return false;
    for (const field of value) {
        if (typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 0xffffffff) return false;
    }
    if (value.length > personalBaseLength && value[personalBaseLength] > willowVisitBits) return false;
    if (value.length < extrasLength) return true;
    const [wood, seeds, charms] = value.slice(personalBaseLength + 1) as [number, number, number];
    return wood <= POUCH_CAP && isValidBag(seeds, SEED_SLOTS) && isValidBag(charms, CHARM_SLOTS);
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
