import type { World } from "@dylanebert/shallot/ecs";
import { nearbyArena } from "../../domain/district-arenas";
import { Zone } from "../../domain/map";
import { applyTraining, Result, TrainingAction, wildNear } from "../../domain/progression";
import { Market } from "../../domain/valley-events";
import { applyBondMoment } from "./bond-handlers";
import { applyAppearance, applyLoadHomestead, applyLoadProfile } from "./homestead";
import { Action, Avatar, CreatureTraining, Inventory, Plot, Story, TownState, Trail } from "./schema";
import { applyValleyAction, grantPath } from "./world-handlers";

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
                const next = applyTraining(training, TrainingAction.Snack, -1);
                if (next) {
                    world.storage(Inventory).crops.set(seat, inventory.crops - 1);
                    world.add(seat, CreatureTraining, next);
                    grantPath(world, seat, "steward", 2, 5);
                }
            }
            continue;
        }
        if (Object.values(TrainingAction).some((id) => id === action)) {
            const { x, z, zone } = world.get(seat, Avatar)!;
            let target = dx;
            if (action === TrainingAction.DistrictArena) {
                const venue = nearbyArena({ zone, x, z });
                if (!inventory.selected || !venue || (venue.pavilion && !world.get(plot, TownState)!.pavilion)) continue;
                target = venue.mode;
            }
            const next = applyTraining(training, action!, wildNear(zone, x, z), target);
            if (next) {
                world.add(seat, CreatureTraining, next);
                if (next.owned && (!training.owned || next.partner !== training.partner))
                    world.storage(Avatar).activeCompanion.set(seat, next.partner + 1);
                if (next.result === Result.Won && training.result === Result.Active) {
                    grantPath(world, seat, "tactician", next.arenaMode ? 5 : 3, 15);
                    if (zone === Zone.Willowbank) {
                        const market = world.get(plot, Trail)!.market;
                        if (!(market & Market.Trial)) world.storage(Trail).market.set(plot, market | Market.Trial);
                    }
                }
            }
            continue;
        }
        if (training.result === Result.Active) continue;
        if (action === Action.BondMoment) { applyBondMoment(world, seat, plot, tick, dx!); continue; }
        applyValleyAction(world, seat, plot, tick, operation.values);
    }
}
