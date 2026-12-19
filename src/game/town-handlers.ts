import { grantCreatureXp } from "../domain/creature-roster";
import { applyDishBoost, dishCount, dishServingCrowns, DISHES, type DishCookEffect } from "../domain/dishes";
import { deliveryCrops, deliveryVolunteer, needsDelivery } from "../domain/market-delivery";
import { TOWN_BUILDINGS } from "../domain/map";
import { addPacked, POUCH_CAP } from "../domain/valley-items";
import { Market, valleyAtmosphere, worldEventBonus } from "../domain/valley-events";
import { nearMarket, valleyShopNear } from "../domain/valley-map";
import { writeRoster } from "./creature-state";
import { Action, Avatar, Bonds, DishBoost, Inventory, MoveIn, PlayerStats, TownState, Trail } from "./schema";
import { grantPath, NPC_KEYS, type ValleyContext, type ValleyHandler } from "./valley-context";

const BOND_MAX = 100;
const COMPANION_TREAT_XP = 20;

function addBond({ world, seat }: ValleyContext, key: typeof NPC_KEYS[number], gain: number) {
    const bonds = world.get(seat, Bonds)!;
    world.storage(Bonds)[key].set(seat, Math.min(BOND_MAX, bonds[key] + gain));
}

function feedPartner({ world, seat, roster }: ValleyContext, gain = COMPANION_TREAT_XP) {
    const next = grantCreatureXp(roster, gain);
    if (next !== roster) writeRoster(world, seat, next);
}

// An unavailable cooking perk also withholds its associated path reward, as before.
const cookEffects: Record<DishCookEffect["kind"], (ctx: ValleyContext, amount: number) => boolean> = {
    companionXp(ctx, amount) {
        if (!ctx.roster.entries.length) return false;
        feedPartner(ctx, amount);
        return true;
    },
    partnerBond(ctx, amount) {
        const partner = ctx.world.get(ctx.seat, Bonds)!.partner;
        addBond(ctx, NPC_KEYS[partner - 1] ?? NPC_KEYS[0], amount);
        return true;
    },
};

/** The farm owner holds the first seat, the one persistence binds to the owner key. */
const isFarmOwner = (world: ValleyContext["world"], seat: number) => world.get(seat, Avatar)?.slot === 0;

const spendCrop = ({ world, seat, inventory }: ValleyContext) => world.storage(Inventory).crops.set(seat, inventory.crops - 1);

/** Willowbank's market, buildings, villagers, kitchen, and shop requests. */
export const townHandlers: Partial<Record<number, ValleyHandler>> = {
    [Action.VolunteerCrops]: ({ world, seat, plot, dx }) => {
        const { market, cropVolunteer } = world.get(plot, Trail)!;
        const next = deliveryVolunteer(market, cropVolunteer - 1, world.get(seat, Avatar)!, dx === 1);
        if (next + 1 !== cropVolunteer) world.storage(Trail).cropVolunteer.set(plot, next + 1);
    },
    [Action.Donate]: ({ world, seat, plot, x, z, zone, inventory }) => {
        const market = world.get(plot, Trail)!.market;
        if (!inventory.selected || !nearMarket({ zone, x, z }) || inventory.crops < deliveryCrops || !needsDelivery(market)) return;
        world.storage(Inventory).crops.set(seat, inventory.crops - deliveryCrops);
        world.storage(Trail).cropVolunteer.set(plot, 0);
        world.storage(Trail).market.set(plot, market | Market.Produce);
        grantPath(world, seat, "steward", 5, 20);
    },
    [Action.BuildTown]: ({ world, seat, plot, dx, inventory }) => {
        const building = TOWN_BUILDINGS[dx];
        if (!building || world.get(plot, TownState)![building.id]) return;
        const proposal = world.storage(MoveIn).proposer;
        if ("moveIn" in building && !isFarmOwner(world, seat)) {
            // A guest's build is a proposal. The owner confirms it with their own build.
            if (!proposal.get(plot)) proposal.set(plot, world.get(seat, Avatar)!.slot + 1);
            return;
        }
        if (inventory.wood < building.wood) return;
        if (building.wood > 0) world.storage(Inventory).wood.set(seat, inventory.wood - building.wood);
        world.storage(TownState)[building.id].set(plot, 1);
        if ("moveIn" in building) proposal.set(plot, 0);
        grantPath(world, seat, "patron", 6, 25);
    },
    [Action.DeclineMoveIn]: ({ world, seat, plot }) => {
        if (isFarmOwner(world, seat)) world.storage(MoveIn).proposer.set(plot, 0);
    },
    [Action.GiftNpc]: (ctx) => {
        const { world, seat, plot, dx, inventory } = ctx;
        const key = NPC_KEYS[dx];
        if (!key || inventory.crops <= 0) return;
        const gain = (world.get(plot, TownState)!.bistro ? 25 : 15) + worldEventBonus(world.get(seat, PlayerStats)!, "patron");
        spendCrop(ctx);
        addBond(ctx, key, gain);
        grantPath(world, seat, "patron", 3, 12);
    },
    [Action.ChoosePartner]: ({ world, seat, dx }) => {
        const key = NPC_KEYS[dx];
        if (!key || world.get(seat, Bonds)![key] < 60) return;
        world.storage(Bonds).partner.set(seat, dx + 1);
        grantPath(world, seat, "patron", 5, 20);
    },
    [Action.Cook]: (ctx) => {
        const { world, seat, dx, inventory } = ctx;
        const dish = DISHES[dx];
        if (!dish || inventory.crops < dish.crops || dishCount(inventory.dishBag, dx) >= POUCH_CAP) return;
        const store = world.storage(Inventory);
        store.crops.set(seat, inventory.crops - dish.crops);
        store.dishBag.set(seat, addPacked(inventory.dishBag, dx, 1));
        if ("onCook" in dish && !cookEffects[dish.onCook.kind](ctx, dish.onCook.amount)) return;
        const [path, points, rankXp] = dish.cookReward;
        grantPath(world, seat, path, points, rankXp);
    },
    [Action.ServeDish]: ({ world, seat, plot, tick, dx, inventory }) => {
        const dish = DISHES[dx];
        if (!dish || dishCount(inventory.dishBag, dx) <= 0) return;
        const store = world.storage(Inventory);
        store.dishBag.set(seat, addPacked(inventory.dishBag, dx, -1));
        const crowns = dishServingCrowns(dish, world.get(plot, TownState)!.bistro);
        if (crowns) store.dishCrowns.set(seat, inventory.dishCrowns + crowns);
        world.add(seat, DishBoost, applyDishBoost(world.get(seat, DishBoost)!, dx, tick));
        grantPath(world, seat, "patron", 3, 15);
    },
    [Action.FeedCompanion]: (ctx) => {
        const { world, seat, inventory, roster } = ctx;
        if (inventory.crops <= 0 || !roster.entries.length) return;
        spendCrop(ctx);
        world.storage(Inventory).fed.set(seat, inventory.fed + 1);
        feedPartner(ctx);
    },
    [Action.SellCrop]: (ctx) => {
        if (ctx.inventory.crops > 0) spendCrop(ctx);
    },
    [Action.FulfillRequest]: (ctx) => {
        const { world, seat, plot, tick, x, z, zone, inventory } = ctx;
        const shop = valleyShopNear({ zone, x, z }, world.get(plot, Trail)!.market, valleyAtmosphere(tick).phase);
        if (shop < 0 || inventory.crops <= 0 || (inventory.requests & (1 << shop))) return;
        spendCrop(ctx);
        world.storage(Inventory).requests.set(seat, inventory.requests | (1 << shop));
    },
};
