import { activeCreature, type CreatureRoster } from "./creature-roster";
import { species, type CompanionPerk } from "./species";
import { Zone } from "./zone";

/**
 * Gathered goods: wood, wild seeds, and the Catch Charms crafted from them. Seed and charm counts
 * share one u32 each, a byte per kind, so the ECS row and the personal save stay a single number.
 */

export const POUCH_CAP = 99;
/** One slot per entry in `SEEDS` (slot 0, Sunwheat, is always free and never counted). */
export const SEED_SLOTS = 4;
export const CHOP_WOOD = 2;
export const LOG_WOOD = 1;

export function getPacked(bag: number, slot: number) {
    return (bag >>> (slot * 8)) & 0xff;
}

/** Add to (or take from) one byte-wide counter, clamped to 0..POUCH_CAP. */
export function addPacked(bag: number, slot: number, amount: number) {
    const next = Math.max(0, Math.min(POUCH_CAP, getPacked(bag, slot) + amount));
    return ((bag & ~(0xff << (slot * 8))) | (next << (slot * 8))) >>> 0;
}

export function unpackBag(bag: number, slots: number): number[] {
    return Array.from({ length: slots }, (_, slot) => getPacked(bag, slot));
}

/** A bag is valid when no byte exceeds the cap and nothing is set above the last slot. */
export function isValidBag(bag: number, slots: number) {
    if (!Number.isInteger(bag) || bag < 0 || bag > 0xffffffff) return false;
    if (slots < 4 && bag >>> (slots * 8) !== 0) return false;
    return unpackBag(bag, slots).every((count) => count <= POUCH_CAP);
}

export function clampWood(wood: number) {
    return Math.max(0, Math.min(POUCH_CAP, wood));
}

/** Catch bonus is in odds percentage points; crafting costs are spent from the satchel. */
export const CATCH_CHARMS = [
    { name: "Woven Charm", bonus: 10, cost: { wood: 2, crops: 1 }, note: "A simple reed knot. +10% catch odds." },
    { name: "Honey Bell", bonus: 20, cost: { wood: 3, crops: 2 }, note: "Sweet and chiming. +20% catch odds." },
    { name: "Lantern Orb", bonus: 40, cost: { wood: 5, crops: 4 }, note: "Warm as a hearth. +40% catch odds." },
] as const;

export const CHARM_SLOTS = CATCH_CHARMS.length;

/** The seed each district's wild plants drop, indexed by `Zone`. Always a gathered seed, never Sunwheat. */
const BIOME_SEEDS: readonly number[] = (() => {
    const bySeed = {
        [Zone.Farm]: 2, [Zone.Willowbank]: 2, [Zone.LanternReach]: 1, [Zone.Mistwood]: 1,
        [Zone.OrchardUplands]: 3, [Zone.CloverHollow]: 2, [Zone.HighlandPines]: 3,
        [Zone.SuncrestRidge]: 3, [Zone.WhisperingFen]: 1, [Zone.BriarwoodVale]: 2,
        [Zone.FrostpeakPass]: 1, [Zone.Coast]: 3, [Zone.Shellbank]: 3,
    } as const satisfies Record<(typeof Zone)[keyof typeof Zone], number>;
    return Object.values(Zone).map((zone) => bySeed[zone]);
})();

export function biomeSeed(zone: number) {
    return BIOME_SEEDS[zone] ?? 2;
}

/** The field perk belongs to the active individual’s species. */
export function activePerk(roster: CreatureRoster): CompanionPerk | undefined {
    const active = activeCreature(roster);
    return active && species[active.species]?.perk;
}

export function charmWoodCost(tier: number, perk?: CompanionPerk) {
    const charm = CATCH_CHARMS[tier];
    return charm ? Math.max(1, charm.cost.wood - (perk?.craftDiscount ?? 0)) : Infinity;
}
