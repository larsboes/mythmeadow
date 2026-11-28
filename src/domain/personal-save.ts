import { canBreedSpecies, EGG_TICKS, type EggProgress } from "./breeding";
import { activeCreature, creatureSlots, packCreature, TRAINING_XP_CAP, unpackRoster, type CreatureRoster } from "./creature-roster";
import { DISHES } from "./dishes";
import { emptyLegendaryProgress, legendaryBits, legendaryVenues, type LegendaryProgress } from "./legendary";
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
const legendaryFields = ["legendaryTag", "legendaryDefeated", "legendaryCaught"] as const;
export const personalFields = [...legacyFields, "rosterActive", ...creatureSlots, ...eggFields, ...legendaryFields] as const;
// Neither tag is a valid creature word (its XP exceeds TRAINING_XP_CAP). No padding is needed.
const eggTag = 0xffffffff;
const legendaryTag = 0xfffffffe;

type LegacyProgress = Record<(typeof legacyFields)[number], number>;
type LegacyCreatures = Pick<LegacyProgress, (typeof legacyCreatureFields)[number]>;
type ProfileSuffix = { roster: CreatureRoster; egg?: EggProgress; legendary: LegendaryProgress };
type PersonalProgress = Omit<LegacyProgress, keyof LegacyCreatures | "dishes"> & Omit<ProfileSuffix, "legendary"> & { legendary?: LegendaryProgress };

export const personalBaseLength = legacyFields.indexOf("notes");
const goodsLength = legacyFields.indexOf("dishBag");

function readProfileSuffix(values: readonly number[]): ProfileSuffix | undefined {
    const start = legacyFields.length + 1;
    const tag = values.findIndex((word, index) => index >= start && (word === eggTag || word === legendaryTag));
    let end = tag < 0 ? values.length : tag;
    const roster = unpackRoster(values[start - 1]!, values.slice(start, end));
    if (!roster) return;
    let egg: EggProgress | undefined;
    if (values[end] === eggTag) {
        const [, first, second, ticksLeft] = values.slice(end, end + eggFields.length);
        if (first === undefined || second === undefined || ticksLeft === undefined || ticksLeft > EGG_TICKS ||
            !canBreedSpecies(first) || !canBreedSpecies(second)) return;
        egg = { parents: [first, second], ticksLeft };
        end += eggFields.length;
    }
    let legendary = emptyLegendaryProgress;
    if (values[end] === legendaryTag) {
        if (values.length - end !== legendaryFields.length) return;
        const defeated = values[end + 1]!, caught = values[end + 2]!;
        if (defeated > legendaryBits || (defeated & ~legendaryBits) || caught > legendaryBits || (caught & ~defeated)) return;
        legendary = { defeated, caught };
        end += legendaryFields.length;
    }
    if (end !== values.length) return;
    for (const { opponent, bit } of legendaryVenues) {
        // With no release or trade, the claimed flag and its single roster entry must agree.
        if (roster.entries.filter((creature) => creature.species === opponent).length !== Number(Boolean(legendary.caught & bit))) return;
    }
    return { roster, ...(egg && { egg }), legendary };
}

/** Accept historical profiles or a compact roster followed by optional tagged progress. */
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
    return value.length <= legacyFields.length || readProfileSuffix(value) !== undefined;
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

/** Store the old profile layout unchanged until there is new tagged progress to append. */
export function encodePersonal({ roster, egg, legendary, ...progress }: PersonalProgress): number[] {
    const prefix = { ...progress, ...legacyProjection(roster), dishes: 0 };
    const values = [...legacyFields.map((field) => prefix[field]), roster.activeSlot, ...roster.entries.map(packCreature)];
    if (egg) values.push(eggTag, ...egg.parents, egg.ticksLeft);
    if (legendary && (legendary.defeated || legendary.caught)) values.push(legendaryTag, legendary.defeated, legendary.caught);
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
export function decodePersonal(values: readonly number[]): Partial<LegacyProgress> & ProfileSuffix {
    const saved = Object.fromEntries(legacyFields.slice(0, values.length).map((field, index) =>
        [field, values[index]])) as Partial<LegacyProgress>;
    return values.length > legacyFields.length ? { ...saved, ...readProfileSuffix(values)! }
        : { ...saved, roster: migrateLegacy(saved), legendary: emptyLegendaryProgress };
}
