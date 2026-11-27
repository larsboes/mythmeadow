import { TOWN_BUILDINGS } from "../domain/map";
import { TRAINING_XP_CAP, xpFields } from "../domain/progression";
import { Market, valleyAtmosphere, worldEventBonus } from "../domain/valley-events";
import { nearMarket, valleyShopNear } from "../domain/valley-map";
import { Action, Bonds, CreatureTraining, Inventory, PlayerStats, TownState, Trail } from "./schema";
import { grantPath, NPC_KEYS, type ValleyContext, type ValleyHandler } from "./valley-context";

const BOND_MAX = 100;
const COMPANION_TREAT_XP = 20;

function addBond({ world, seat }: ValleyContext, key: typeof NPC_KEYS[number], gain: number) {
    const bonds = world.get(seat, Bonds)!;
    world.storage(Bonds)[key].set(seat, Math.min(BOND_MAX, bonds[key] + gain));
}

function feedPartner({ world, seat, training }: ValleyContext) {
    const xpField = xpFields[training.partner] ?? "mossXp";
    world.storage(CreatureTraining)[xpField].set(seat, Math.min(TRAINING_XP_CAP, training[xpField] + COMPANION_TREAT_XP));
}

const spendCrop = ({ world, seat, inventory }: ValleyContext) => world.storage(Inventory).crops.set(seat, inventory.crops - 1);

/** Recipes by index: 0 plates a dish, 1 is a companion treat, 2 is a meal for your partner. */
const recipes: readonly ((ctx: ValleyContext) => void)[] = [
    (ctx) => {
        ctx.world.storage(Inventory).dishes.set(ctx.seat, ctx.inventory.dishes + 1);
        grantPath(ctx.world, ctx.seat, "steward", 4, 20);
    },
    (ctx) => {
        if (!ctx.training.owned) return;
        feedPartner(ctx);
        grantPath(ctx.world, ctx.seat, "tactician", 2, 15);
    },
    (ctx) => {
        const partner = ctx.world.get(ctx.seat, Bonds)!.partner;
        addBond(ctx, NPC_KEYS[Math.max(0, partner - 1)] ?? "iona", 15);
        grantPath(ctx.world, ctx.seat, "patron", 3, 20);
    },
];

/** Willowbank's market, buildings, villagers, kitchen, and shop requests. */
export const townHandlers: Partial<Record<number, ValleyHandler>> = {
    [Action.Donate]: ({ world, seat, plot, x, z, zone, inventory }) => {
        const market = world.get(plot, Trail)!.market;
        if (!inventory.selected || !nearMarket({ zone, x, z }) || inventory.crops < 2 || (market & Market.Produce)) return;
        world.storage(Inventory).crops.set(seat, inventory.crops - 2);
        world.storage(Trail).market.set(plot, market | Market.Produce);
        grantPath(world, seat, "steward", 5, 20);
    },
    [Action.BuildTown]: ({ world, seat, plot, dx, inventory }) => {
        const building = TOWN_BUILDINGS[dx];
        if (!building || world.get(plot, TownState)![building.id] || inventory.wood < building.wood) return;
        if (building.wood > 0) world.storage(Inventory).wood.set(seat, inventory.wood - building.wood);
        world.storage(TownState)[building.id].set(plot, 1);
        grantPath(world, seat, "patron", 6, 25);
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
        if (ctx.inventory.crops <= 0) return;
        spendCrop(ctx);
        recipes[ctx.dx]?.(ctx);
    },
    [Action.ServeDish]: ({ world, seat, inventory }) => {
        if (inventory.dishes <= 0) return;
        world.storage(Inventory).dishes.set(seat, inventory.dishes - 1);
        grantPath(world, seat, "patron", 3, 15);
    },
    [Action.FeedCompanion]: (ctx) => {
        const { world, seat, inventory, training } = ctx;
        if (inventory.crops <= 0 || !training.owned) return;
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
