import type { World } from "@dylanebert/shallot/ecs";
import { addPacked } from "../domain/valley-items";
import { valleyAtmosphere } from "../domain/valley-events";
import { valleyShopNear } from "../domain/valley-map";
import { bondOptions, willowVisits } from "../domain/willowbank-visits";
import { Avatar, Bonds, Inventory, Trail } from "./schema";

/** Confirm the scene before changing a personal record or consuming a dish. */
export function applyBondMoment(world: World, seat: number, plot: number, tick: number, id: number) {
    const inventory = world.get(seat, Inventory)!;
    if (!inventory.selected) return;
    const bonds = world.get(seat, Bonds)!;
    const { market } = world.get(plot, Trail)!;
    const { phase } = valleyAtmosphere(tick);
    const shop = valleyShopNear(world.get(seat, Avatar)!, market, phase);
    const resident = willowVisits[shop];
    if (!resident || !bondOptions(shop, { market, phase, dishBag: inventory.dishBag, bonds }).some((option) => option.id === id)) return;

    const storage = world.storage(Bonds);
    if (id === resident.favorite.id) {
        world.storage(Inventory).dishBag.set(seat, addPacked(inventory.dishBag, resident.favorite.dish, -1));
        storage[resident.bond].set(seat, Math.min(100, bonds[resident.bond] + 25));
    }
    storage.notes.set(seat, bonds.notes | (1 << id));
}
