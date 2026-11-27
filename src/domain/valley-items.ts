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

export type CompanionPerk = {
    readonly name: string;
    readonly note: string;
    /** Extra seeds from each wild plant. */
    readonly seeds?: number;
    /** Extra wood from each tree. */
    readonly wood?: number;
    /** Extra catch each time you fish. */
    readonly fish?: number;
    /** Extra items from each Dew Orb or satchel. */
    readonly pickups?: number;
    /** Wood saved when crafting a charm. */
    readonly craftDiscount?: number;
    /** Bonus rank XP from each Dew Orb or satchel. */
    readonly pickupXp?: number;
};

/** One perk per species, in `species` order. The partner's perk applies while you explore. */
export const COMPANION_PERKS: readonly CompanionPerk[] = [
    { name: "Sprout Sense", note: "+1 seed from wild plants", seeds: 1 },
    { name: "Lantern Eyes", note: "Charms cost 1 less wood", craftDiscount: 1 },
    { name: "Ember Axe", note: "+1 wood from trees", wood: 1 },
    { name: "Creek Luck", note: "Extra catch when fishing", fish: 1 },
    { name: "Bramble Nose", note: "+1 item from Dew Orbs", pickups: 1 },
    { name: "Night Scout", note: "+10 rank XP from Dew Orbs", pickupXp: 10 },
];

/** The partner's perk, if that creature has joined you. */
export function activePerk(owned: number, partner: number): CompanionPerk | undefined {
    return owned & (1 << partner) ? COMPANION_PERKS[partner] : undefined;
}

export function charmWoodCost(tier: number, perk?: CompanionPerk) {
    const charm = CATCH_CHARMS[tier];
    return charm ? Math.max(1, charm.cost.wood - (perk?.craftDiscount ?? 0)) : Infinity;
}
