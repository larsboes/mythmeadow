import { EGG_TICKS, type EggProgress } from "./breeding";
import { activeCreature, creatureSlots, packCreature, TRAINING_XP_CAP, unpackRoster, type CreatureRoster } from "./creature-roster";
import { DISHES } from "./dishes";
import { species } from "./species";
import { addPacked, isValidBag, CHARM_SLOTS, POUCH_CAP, SEED_SLOTS } from "./valley-items";
import { willowVisitBits } from "./willowbank-visits";

const xpFields = ["mossXp", "glowXp", "cinderXp", "dewXp", "foxXp", "owlXp"] as const;
const legacyCreatureFields = ["owned", "partner", ...xpFields] as const;

/**
 * The personal profile's field order. Saves store these values by position, so append new fields
 * at the end and never reorder or remove one. `dishes` is the legacy tart count, now read only
 * for migration. All cooked dishes go in `dishBag`. Active boosts are room-only.
 */
const legacyFields = [
    "crops", "dishes", "rankXp", "steward", "tactician", "explorer", "patron",
    "iona", "ellis", "vera", "coop", "partnerBond", ...legacyCreatureFields, "caughtTotal",
    "notes", "wood", "seedBag", "charmBag", "dishBag",
] as const;
const eggFields = ["eggTag", "eggFirst", "eggSecond", "eggTicksLeft"] as const;
export const personalFields = [...legacyFields, "rosterActive", ...creatureSlots, ...eggFields] as const;
// Not a valid packed creature (its XP bits exceed TRAINING_XP_CAP). No need to pad the roster.
const eggTag = 0xffffffff;

type LegacyProgress = Record<(typeof legacyFields)[number], number>;
type LegacyCreatures = Pick<LegacyProgress, (typeof legacyCreatureFields)[number]>;
type PersonalProgress = Omit<LegacyProgress, keyof LegacyCreatures | "dishes"> & { roster: CreatureRoster; egg?: EggProgress };

export const personalBaseLength = legacyFields.indexOf("notes");
const goodsLength = legacyFields.indexOf("dishBag");

function rosterEnd(values: readonly number[]) {
    const start = values.indexOf(eggTag, legacyFields.length + 1);
    return start < 0 ? values.length : start;
}

/** Accept historical profiles or a compact roster followed by an optional tagged egg. */
export function isPersonalProgress(value: unknown): value is number[] {
    if (!Array.isArray(value) ||
        (value.length !== personalBaseLength && value.length !== personalBaseLength + 1 &&
            value.length !== goodsLength && (value.length < legacyFields.length || value.length > personalFields.length))) return false;
    for (const field of value) {
        if (typeof field !== "number" || !Number.isInteger(field) || field < 0 || field > 0xffffffff) return false;
    }
    if (value.length > personalBaseLength && value[personalBaseLength] > willowVisitBits) return false;
    if (value.length < goodsLength) return true;
    const [wood, seeds, charms, dishes = 0] = value.slice(personalBaseLength + 1, legacyFields.length) as [number, number, number, number?];
    if (wood > POUCH_CAP || !isValidBag(seeds, SEED_SLOTS) || !isValidBag(charms, CHARM_SLOTS) || !isValidBag(dishes, DISHES.length)) return false;
    if (value.length <= legacyFields.length) return true;
    const end = rosterEnd(value);
    if (!unpackRoster(value[legacyFields.length], value.slice(legacyFields.length + 1, end))) return false;
    if (end === value.length) return true;
    if (value.length - end !== eggFields.length) return false;
    const [, first, second, ticksLeft] = value.slice(end);
    return species[first] !== undefined && species[second] !== undefined && ticksLeft <= EGG_TICKS;
}

/** Collapse duplicates to the active individual or the highest-XP individual of each species. */
function legacyProjection(roster: CreatureRoster): LegacyCreatures {
    let owned = 0;
    const active = activeCreature(roster);
    const xp = xpFields.map((_, id) => {
        const entries = roster.entries.filter((creature) => creature.species === id);
        if (entries.length) owned |= 1 << id;
        return active?.species === id ? active.xp : Math.max(0, ...entries.map((creature) => creature.xp));
    });
    const partner = active && active.species < xpFields.length ? active.species : Math.max(0, xpFields.findIndex((_, id) => owned & (1 << id)));
    return { owned, partner, ...Object.fromEntries(xpFields.map((field, i) => [field, xp[i]])) } as LegacyCreatures;
}

/** Store the old prefix and compact roster unchanged, with the egg appended only while present. */
export function encodePersonal({ roster, egg, ...progress }: PersonalProgress): number[] {
    const prefix = { ...progress, ...legacyProjection(roster), dishes: 0 };
    const values = [...legacyFields.map((field) => prefix[field]), roster.activeSlot, ...roster.entries.map(packCreature)];
    if (egg) values.push(eggTag, ...egg.parents, egg.ticksLeft);
    return values;
}

/** Old saves have at most one individual per species and no shiny flag. */
function migrateLegacy(saved: Partial<LegacyCreatures>): CreatureRoster {
    const entries = xpFields.flatMap((field, id) => ((saved.owned ?? 0) & (1 << id))
        ? [{ species: id, xp: Math.min(TRAINING_XP_CAP, saved[field] ?? 0), shiny: false }]
        : []);
    return { entries, activeSlot: Math.max(0, entries.findIndex((creature) => creature.species === saved.partner)) };
}

/** Fold the old tart counter into slot 0 under the packed pouch's normal per-slot cap. */
export function restoreDishBag(saved: Partial<Pick<LegacyProgress, "dishBag" | "dishes">>) {
    return addPacked(saved.dishBag ?? 0, 0, saved.dishes ?? 0);
}

/** Read a validated profile by name, migrating the roster only if its suffix is absent. */
export function decodePersonal(values: readonly number[]): Partial<LegacyProgress> & { roster: CreatureRoster; egg?: EggProgress } {
    const saved = Object.fromEntries(legacyFields.slice(0, values.length).map((field, index) =>
        [field, values[index]])) as Partial<LegacyProgress>;
    const end = rosterEnd(values);
    const roster = values.length > legacyFields.length
        ? unpackRoster(values[legacyFields.length]!, values.slice(legacyFields.length + 1, end))!
        : migrateLegacy(saved);
    if (end === values.length) return { ...saved, roster };
    return { ...saved, roster, egg: { parents: [values[end + 1]!, values[end + 2]!], ticksLeft: values[end + 3]! } };
}
