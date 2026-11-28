import type { World } from "@dylanebert/shallot/ecs";
import { shinyBoost } from "../domain/breeding";
import { addPacked, seedBagSlot } from "../domain/valley-items";
import { GardenPlots, Inventory, PlayerStats } from "./schema";

/** Shared plot fields in saved garden order. */
export const PLOT_KEYS = ["p0", "p1", "p2", "p3", "p4"] as const;

/** Read the room's garden in plot order. */
export function readGarden(world: World, plot: number) {
    const garden = world.get(plot, GardenPlots)!;
    return PLOT_KEYS.map((key) => garden[key]);
}

/** Award or spend a finite seed without touching the other word of the pouch. */
export function changeSeeds(world: World, seat: number, seed: number, amount: number) {
    const { field, slot } = seedBagSlot(seed);
    const before = world.get(seat, Inventory)![field];
    world.storage(Inventory)[field].set(seat, addPacked(before, slot, amount));
}

/** The shared garden and acting seat's path are sampled at acquisition. */
export function currentShinyBonus(world: World, seat: number, plot: number) {
    return shinyBoost(readGarden(world, plot), world.get(seat, PlayerStats)!).total;
}
