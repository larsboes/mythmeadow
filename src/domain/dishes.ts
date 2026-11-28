import { getPacked } from "./valley-items";
import { TICKS_PER_SECOND, type PathKey } from "./valley-events";

const Boost = { Catch: 1, CreatureXp: 2, Forage: 3 } as const;
const boostLabels = {
    [Boost.Catch]: "% catch chance",
    [Boost.CreatureXp]: " creature XP",
    [Boost.Forage]: " item when foraging",
} as const;

/** A reward applied when cooking, independent of the timed serving boost. */
export type DishCookEffect = Readonly<{ kind: "companionXp" | "partnerBond"; amount: number }>;

/** Recipe data shared by the room and the kitchen. */
export type Dish = Readonly<{
    name: string;
    crops: number;
    kind: (typeof Boost)[keyof typeof Boost];
    strength: number;
    duration: number;
    cookReward: readonly [path: PathKey, points: number, rankXp: number];
    onCook?: DishCookEffect;
    serveCrowns?: Readonly<{ base: number; bistro: number }>;
}>;

/** Append-only: recipe indices are used in intents and each occupies a byte in the saved u32 bag. */
export const DISHES = [
    { name: "Moonberry Tart", crops: 1, kind: Boost.Catch, strength: 20, duration: 90 * TICKS_PER_SECOND,
        cookReward: ["steward", 4, 20], serveCrowns: { base: 35, bistro: 45 } },
    { name: "Herb & Fish Chowder", crops: 1, kind: Boost.CreatureXp, strength: 5, duration: 90 * TICKS_PER_SECOND,
        cookReward: ["tactician", 2, 15], onCook: { kind: "companionXp", amount: 20 } },
    { name: "Starlight Tea", crops: 1, kind: Boost.Forage, strength: 1, duration: 90 * TICKS_PER_SECOND,
        cookReward: ["patron", 3, 20], onCook: { kind: "partnerBond", amount: 15 } },
] as const satisfies readonly Dish[];

/** Count the cooked dishes at a recipe's index in the packed bag. */
export const dishCount = (dishBag: number, index: number) => getPacked(dishBag, index);

/** Crowns earned for serving a dish, with any Bistro upgrade. */
export const dishServingCrowns = (dish: Dish, bistro: number) => dish.serveCrowns?.[bistro ? "bistro" : "base"] ?? 0;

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
    return `+${dish.strength}${boostLabels[dish.kind]}`;
}

const cookLabels = {
    companionXp: " XP for your companion, if you have one",
    partnerBond: " bond with your partner or Iona",
} as const;

/** Describe the immediate cooking perk, if this recipe has one. */
export function dishCookingEffect(dish: Dish) {
    const effect = dish.onCook;
    return effect ? `+${effect.amount}${cookLabels[effect.kind]}` : undefined;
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
