import { getPacked } from "./valley-items";
import { TICKS_PER_SECOND } from "./valley-events";

const Boost = { Catch: 1, CreatureXp: 2, Forage: 3 } as const;
const boostLabels = {
    [Boost.Catch]: "catch odds (pp)",
    [Boost.CreatureXp]: "creature training XP",
    [Boost.Forage]: "forage yield",
} as const;

/** Moonberry Tart keeps the original `dishes` save counter and is used by villager visits. */
export const TART = 0;

/** Append-only: recipe indices are used in intents and in the saved dish bag. */
export const DISHES = [
    { name: "Moonberry Tart", crops: 1, kind: Boost.Catch, strength: 20, duration: 90 * TICKS_PER_SECOND,
        cookReward: ["steward", 4, 20] },
    { name: "Herb & Fish Chowder", crops: 1, kind: Boost.CreatureXp, strength: 5, duration: 90 * TICKS_PER_SECOND,
        cookReward: ["tactician", 2, 15] },
    { name: "Starlight Tea", crops: 1, kind: Boost.Forage, strength: 1, duration: 90 * TICKS_PER_SECOND,
        cookReward: ["patron", 3, 20] },
] as const;

export const DISH_BAG_SLOTS = DISHES.length - 1;
type Dish = (typeof DISHES)[number];

/** Look up a cooked dish in its legacy counter or its packed slot. */
export function dishCount(inventory: { dishes: number; dishBag: number }, index: number) {
    return index === TART ? inventory.dishes : getPacked(inventory.dishBag, index - 1);
}

/** Crowns earned for serving a Moonberry Tart, with the Bistro upgrade. */
export const tartCrowns = (bistro: number) => bistro ? 45 : 35;

/** A seat's temporary boost. Kind 0 means no dish has been served. */
export type DishBoostState = { kind: number; endTick: number };

/** The effect and time left at a particular simulation tick. */
export type ActiveDishBoost = { dish: Dish; remainingTicks: number };

/** Serving replaces the old boost (including refreshing the same kind), never stacks. */
export function applyDishBoost(state: DishBoostState, index: number, tick: number): DishBoostState {
    const dish = DISHES[index];
    return dish ? { kind: dish.kind, endTick: tick + dish.duration } : state;
}

/** The end tick is exclusive. */
export function activeBoost(state: DishBoostState, tick: number): ActiveDishBoost | undefined {
    if (tick >= state.endTick) return;
    const dish = DISHES.find(({ kind }) => kind === state.kind);
    if (dish) return { dish, remainingTicks: state.endTick - tick };
}

/** Describe a boost in both the kitchen and the HUD. */
export function dishEffect(dish: Dish) {
    return `+${dish.strength} ${boostLabels[dish.kind]}`;
}

function bonus(boost: ActiveDishBoost | undefined, kind: Dish["kind"]) {
    return boost?.dish.kind === kind ? boost.dish.strength : 0;
}

/** Combine a dish and charm's percentage-point bonuses without exceeding certainty. */
export function boostedCatchOdds(base: number, boost?: ActiveDishBoost, charmBonus = 0) {
    return Math.min(100, base + charmBonus + bonus(boost, Boost.Catch));
}

/** Extra XP earned through creature training, before the creature's XP cap. */
export function boostedTrainingXp(base: number, boost?: ActiveDishBoost) {
    return base + bonus(boost, Boost.CreatureXp);
}

/** Extra items for a successful forage. */
export function boostedForageYield(base: number, boost?: ActiveDishBoost) {
    return base + bonus(boost, Boost.Forage);
}
