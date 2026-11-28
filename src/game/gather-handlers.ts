import { activeBoost, boostedForageYield } from "../domain/dishes";
import { activeFelled, encodeFelled, felledIn, nextGroveSlot } from "../domain/grove";
import { forageNear, isNearWater, natureNear, treeNear } from "../domain/map";
import { pickupNear, PICKUPS } from "../domain/pickups";
import {
    activePerk, addPacked, biomeSeed, CATCH_CHARMS, charmWoodCost, CHOP_WOOD, clampWood, LOG_WOOD,
} from "../domain/valley-items";
import { TICKS_PER_SECOND, valleyAtmosphere, worldEventBonus } from "../domain/valley-events";
import { Action, Avatar, DishBoost, ForageState, Grove, Inventory, PlayerStats, TownState } from "./schema";
import { grantPath, type ValleyContext, type ValleyHandler } from "./valley-context";

const GROVE_KEYS = ["t0", "t1", "t2", "t3", "t4", "t5", "t6", "t7"] as const;

const perkOf = ({ training }: ValleyContext) => activePerk(training.owned, training.partner);

/** Gathering in the valley: forage spots, wild seeds and wood, trees, pickups, charms, and fishing. */
export const gatherHandlers: Partial<Record<number, ValleyHandler>> = {
    [Action.Forage]: (ctx) => {
        const { world, seat, plot, tick, x, z, zone, inventory } = ctx;
        const boost = activeBoost(world.get(seat, DishBoost)!, tick);
        const collected = world.get(plot, ForageState)!.collected;
        const found = forageNear(zone, x, z, collected, valleyAtmosphere(tick).weather === "rain");
        if (found >= 0) {
            world.storage(ForageState).collected.set(plot, collected | (1 << found));
            world.storage(Inventory).foraged.set(seat, inventory.foraged + boostedForageYield(1, boost));
            grantPath(world, seat, "explorer", 2, 10);
            return;
        }
        const perk = perkOf(ctx);
        const nature = natureNear(zone, x, z);
        if (nature === "seeds") {
            const amount = 1 + (perk?.seeds ?? 0) + worldEventBonus(world.get(seat, PlayerStats)!, "explorer");
            world.storage(Inventory).seedBag.set(seat, addPacked(inventory.seedBag, biomeSeed(zone), boostedForageYield(amount, boost)));
            grantPath(world, seat, "steward", 2, 6);
        } else if (nature === "wood") {
            world.storage(Inventory).wood.set(seat, clampWood(inventory.wood + boostedForageYield(LOG_WOOD + (perk?.wood ?? 0), boost)));
            grantPath(world, seat, "explorer", 2, 8);
        }
    },
    [Action.ChopTree]: (ctx) => {
        const { world, seat, plot, tick, x, z, zone, inventory } = ctx;
        const grove = world.get(plot, Grove)!;
        const slots = GROVE_KEYS.map((k) => grove[k]);
        const nowSeconds = Math.floor(tick / TICKS_PER_SECOND);
        const idx = treeNear(zone, x, z, felledIn(activeFelled(slots, nowSeconds), zone));
        if (idx < 0) return;
        const perk = perkOf(ctx);
        world.storage(Grove)[GROVE_KEYS[nextGroveSlot(slots, nowSeconds)]!].set(plot, encodeFelled(zone, idx, nowSeconds));
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 3);
        const cottageBonus = world.get(plot, TownState)!.cottage ? 1 : 0;
        world.storage(Inventory).wood.set(seat, clampWood(inventory.wood + CHOP_WOOD + cottageBonus + (perk?.wood ?? 0)));
        if (perk?.seeds) world.storage(Inventory).seedBag.set(seat, addPacked(inventory.seedBag, biomeSeed(zone), perk.seeds));
        grantPath(world, seat, "steward", 2, 8);
    },
    [Action.OpenPickup]: (ctx) => {
        const { world, seat, plot, x, z, zone, inventory } = ctx;
        const grove = world.get(plot, Grove)!;
        const found = pickupNear(zone, x, z, grove.pickups);
        if (found < 0) return;
        const perk = perkOf(ctx);
        const { reward } = PICKUPS[found]!;
        const amount = reward.amount + (perk?.pickups ?? 0);
        const bit = 1 << found;
        world.storage(Grove).pickups.set(plot, grove.pickups | bit);
        const store = world.storage(Inventory);
        // The world bit removes the pickup for everyone; the private claim pays only this seat.
        store.openedPickups.set(seat, inventory.openedPickups | bit);
        if (reward.kind === "charm") store.charmBag.set(seat, addPacked(inventory.charmBag, reward.tier, amount));
        else if (reward.kind === "seed") store.seedBag.set(seat, addPacked(inventory.seedBag, reward.seed, amount));
        else if (reward.kind === "wood") store.wood.set(seat, clampWood(inventory.wood + amount));
        grantPath(world, seat, "explorer", 4, 15 + (perk?.pickupXp ?? 0));
    },
    [Action.CraftCharm]: (ctx) => {
        const { world, seat, dx, inventory } = ctx;
        const charm = CATCH_CHARMS[dx];
        const woodCost = charmWoodCost(dx, perkOf(ctx));
        if (!charm || inventory.wood < woodCost || inventory.crops < charm.cost.crops) return;
        const store = world.storage(Inventory);
        store.wood.set(seat, inventory.wood - woodCost);
        store.crops.set(seat, inventory.crops - charm.cost.crops);
        store.charmBag.set(seat, addPacked(inventory.charmBag, dx, 1));
        grantPath(world, seat, "steward", 3, 12);
    },
    [Action.Fish]: (ctx) => {
        const { world, seat, x, z, zone, inventory } = ctx;
        if (!isNearWater(zone, x, z)) return;
        world.storage(Inventory).fished.set(seat, inventory.fished + 1 + (perkOf(ctx)?.fish ?? 0));
        grantPath(world, seat, "explorer", 2, 10);
    },
};
