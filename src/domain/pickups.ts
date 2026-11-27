import type { Tile } from "./map";
import { Zone } from "./zone";

export type PickupReward =
    | { readonly kind: "charm"; readonly tier: number; readonly amount: number }
    | { readonly kind: "seed"; readonly seed: number; readonly amount: number }
    | { readonly kind: "wood"; readonly amount: number }
    | { readonly kind: "crowns"; readonly amount: number };

export type Pickup = {
    readonly zone: number;
    readonly tile: Tile;
    readonly name: string;
    readonly reward: PickupReward;
    /** Set when the tile can be reached only with this ability. */
    readonly gate?: "reed" | "briar";
};

/**
 * Items waiting on the ground. Each one is opened once per
 * homestead. The index is a bit in the shared save, so only append: never reorder or remove.
 */
export const PICKUPS: readonly Pickup[] = [
    { zone: Zone.Farm, tile: [13, 18], name: "Windfall bundle", reward: { kind: "wood", amount: 3 } },
    { zone: Zone.Willowbank, tile: [14, 10], name: "Market dew orb", reward: { kind: "charm", tier: 0, amount: 1 } },
    { zone: Zone.Willowbank, tile: [27, 12], name: "Meadow seed satchel", reward: { kind: "seed", seed: 2, amount: 2 } },
    { zone: Zone.LanternReach, tile: [21, 19], name: "Lantern dew orb", reward: { kind: "charm", tier: 1, amount: 1 } },
    { zone: Zone.Mistwood, tile: [16, 4], name: "Mist seed satchel", reward: { kind: "seed", seed: 1, amount: 2 } },
    { zone: Zone.Mistwood, tile: [20, 4], name: "Lost purse", reward: { kind: "crowns", amount: 35 } },
    { zone: Zone.OrchardUplands, tile: [10, 7], name: "Lost purse", reward: { kind: "crowns", amount: 40 } },
    { zone: Zone.OrchardUplands, tile: [14, 15], name: "Woodcutter's bundle", reward: { kind: "wood", amount: 3 } },
    { zone: Zone.CloverHollow, tile: [12, 5], name: "Clover dew orb", reward: { kind: "charm", tier: 0, amount: 2 } },
    { zone: Zone.HighlandPines, tile: [14, 15], name: "Pine seed satchel", reward: { kind: "seed", seed: 3, amount: 2 } },
    { zone: Zone.SuncrestRidge, tile: [20, 7], name: "Ridge dew orb", reward: { kind: "charm", tier: 1, amount: 1 } },
    { zone: Zone.WhisperingFen, tile: [14, 19], name: "Fen seed satchel", reward: { kind: "seed", seed: 1, amount: 3 }, gate: "reed" },
    { zone: Zone.BriarwoodVale, tile: [5, 13], name: "Woodcutter's bundle", reward: { kind: "wood", amount: 4 } },
    { zone: Zone.FrostpeakPass, tile: [20, 13], name: "Frostpeak lantern orb", reward: { kind: "charm", tier: 2, amount: 1 } },
    { zone: Zone.Coast, tile: [18, 13], name: "Lost purse", reward: { kind: "crowns", amount: 60 } },
    { zone: Zone.CloverHollow, tile: [13, 10], name: "Hollow seed satchel", reward: { kind: "seed", seed: 2, amount: 2 } },
];

/** Every pickup bit that can be set. */
export const PICKUP_MASK = (2 ** PICKUPS.length - 1) >>> 0;

export function isPickupMask(value: number) {
    return Number.isInteger(value) && value >= 0 && value <= PICKUP_MASK;
}

/** The unopened pickup beside this tile (Manhattan distance 1), or -1. */
export function pickupNear(zone: number, x: number, z: number, collected: number) {
    return PICKUPS.findIndex(({ zone: here, tile }, index) =>
        here === zone && !(collected & (1 << index)) && Math.abs(x - tile[0]) + Math.abs(z - tile[1]) <= 1);
}
