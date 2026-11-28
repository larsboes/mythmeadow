import type { World } from "@dylanebert/shallot/ecs";
import { activeBoost } from "../domain/dishes";
import { nearbyArena } from "../domain/district-arenas";
import { Zone } from "../domain/map";
import { applyTraining, Result, TRAINING_XP_CAP, TrainingAction, wildNear, xpFields, type Training } from "../domain/progression";
import { addPacked, CATCH_CHARMS, getPacked } from "../domain/valley-items";
import { Market, valleyAtmosphere, worldEventBonus } from "../domain/valley-events";
import { applyBondMoment } from "./bond-handlers";
import { applyAppearance, applyLoadHomestead, applyLoadProfile } from "./homestead";
import { Action, Avatar, CreatureTraining, DishBoost, Inventory, PlayerStats, Plot, Story, TownState, Trail } from "./schema";
import { grantPath } from "./valley-context";
import { applyValleyAction } from "./world-handlers";

export { buildFarmSnapshot } from "./snapshot";
export { validateFarmIntent } from "./validation";

/** Dispatch validated client operations for a seat on the current simulation tick. */
export function applyFarmIntent(world: World, seat: number, tick: number, operations: readonly { tick: number; values: number[] }[]) {
    const [plot] = world.query([Plot, Story]);
    if (plot === undefined) return;
    for (const operation of operations) {
        if (operation.tick !== tick) continue;
        const [action, dx] = operation.values;
        if (action === Action.LoadProfile) { applyLoadProfile(world, seat, operation.values); continue; }
        if (action === Action.LoadHomestead) { applyLoadHomestead(world, seat, plot, operation.values); continue; }
        if (action === Action.Appearance) { applyAppearance(world, seat, operation.values); continue; }

        const training = world.get(seat, CreatureTraining)!;
        const inventory = world.get(seat, Inventory)!;
        if (action === Action.BattleSnack) {
            if (training.result === Result.Active && inventory.crops > 0) {
                const boost = activeBoost(world.get(seat, DishBoost)!, tick);
                const next = applyTraining(training, TrainingAction.Snack, -1, undefined, 0, boost);
                if (next) {
                    world.storage(Inventory).crops.set(seat, inventory.crops - 1);
                    commitTraining(world, seat, training, next);
                    grantPath(world, seat, "steward", 2, 5);
                }
            }
            continue;
        }
        if (Object.values(TrainingAction).some((id) => id === action)) {
            const boost = activeBoost(world.get(seat, DishBoost)!, tick);
            const { x, z, zone } = world.get(seat, Avatar)!;
            const atmo = valleyAtmosphere(world.get(plot, Trail)!.clock);
            const nearbyWild = wildNear(zone, x, z, atmo.weather, atmo.time);
            let target = dx;
            if (action === TrainingAction.DistrictArena) {
                const venue = nearbyArena({ zone, x, z });
                if (!inventory.selected || !venue || (venue.pavilion && !world.get(plot, TownState)!.pavilion)) continue;
                target = venue.mode;
            }
            if (action === TrainingAction.CatchCharm) {
                const charm = CATCH_CHARMS[dx!];
                if (!charm || getPacked(inventory.charmBag, dx!) <= 0) continue;
                const next = applyTraining(training, TrainingAction.Catch, nearbyWild, undefined, charm.bonus, boost);
                if (next) {
                    world.storage(Inventory).charmBag.set(seat, addPacked(inventory.charmBag, dx!, -1));
                    commitTraining(world, seat, training, next);
                }
                continue;
            }
            const next = applyTraining(training, action!, nearbyWild, target, 0, boost);
            if (next) {
                if (commitTraining(world, seat, training, next) && zone === Zone.Willowbank) {
                    const market = world.get(plot, Trail)!.market;
                    if (!(market & Market.Trial)) world.storage(Trail).market.set(plot, market | Market.Trial);
                }
            }
            continue;
        }
        if (training.result === Result.Active) continue;
        if (action === Action.BondMoment) { applyBondMoment(world, seat, plot, tick, dx!); continue; }
        applyValleyAction(world, seat, plot, tick, operation.values);
    }
}

/**
 * Store the next training state and follow a newly owned partner. On a victory, grant Tactician
 * points and the Tactician world-event XP. Returns true when this step won the bout.
 */
function commitTraining(world: World, seat: number, before: Training, next: Training) {
    if (next.owned && (!before.owned || next.partner !== before.partner))
        world.storage(Avatar).activeCompanion.set(seat, next.partner + 1);
    const won = next.result === Result.Won && before.result === Result.Active;
    if (won) {
        const xpField = xpFields[next.partner];
        const bonus = worldEventBonus(world.get(seat, PlayerStats)!, "tactician");
        if (xpField && bonus) {
            const gain = Math.min(bonus, Math.max(0, TRAINING_XP_CAP - next[xpField]));
            next = { ...next, [xpField]: next[xpField] + gain, rewardXp: next.rewardXp + gain };
        }
    }
    world.add(seat, CreatureTraining, next);
    if (won) grantPath(world, seat, "tactician", next.arenaMode ? 5 : 3, 15);
    return won;
}
