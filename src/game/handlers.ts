import type { World } from "@dylanebert/shallot/ecs";
import { resolvedLesson } from "../domain/school";
import { rollShiny } from "../domain/breeding";
import { grantCreatureXp } from "../domain/creature-roster";
import { activeBoost } from "../domain/dishes";
import { nearbyArena } from "../domain/district-arenas";
import { Zone } from "../domain/map";
import { applyTraining, Result, TrainingAction, wildNear, xpFor, type Training } from "../domain/progression";
import { addPacked, CATCH_CHARMS, getPacked } from "../domain/valley-items";
import { Market, valleyAtmosphere, worldEventBonus } from "../domain/valley-events";
import { valleyAccess } from "../domain/valley-map";
import { applyBondMoment } from "./bond-handlers";
import { applyBreed } from "./breeding";
import { nextCreatureRoll } from "./creature-random";
import { readTraining, writeTraining } from "./creature-state";
import { currentShinyBonus } from "./garden-state";
import { applyAppearance, applyLoadHomestead, applyLoadProfile } from "./homestead";
import { Action, Avatar, CreatureTraining, DishBoost, Inventory, PlayerStats, Plot, School, Story, TownState, Trail } from "./schema";
import { grantPath } from "./valley-context";
import { applyValleyAction } from "./world-handlers";

export { buildFarmSnapshot } from "./snapshot";
export { validateFarmIntent } from "./validation";

/** Dispatch validated client operations for a seat on the current simulation tick. */
export function applyFarmIntent(world: World, seat: number, tick: number, operations: readonly { tick: number; values: number[]; id?: number }[]) {
    const [plot] = world.query([Plot, Story]);
    if (plot === undefined) return;
    for (const operation of operations) {
        if (operation.tick !== tick) continue;
        const [action, dx, dz] = operation.values;
        if (action === Action.LoadProfile) { applyLoadProfile(world, seat, tick, operation.values); continue; }
        if (action === Action.LoadHomestead) { applyLoadHomestead(world, seat, plot, operation.values); continue; }
        if (action === Action.Appearance) { applyAppearance(world, seat, operation.values); continue; }

        const inventory = world.get(seat, Inventory)!;
        // Hydration runs first. An appearance in this tick admits later operations in order.
        if (!inventory.selected) continue;
        const battle = world.get(seat, CreatureTraining)!;
        if (action === Action.BattleSnack) {
            if (battle.result === Result.Active && inventory.crops > 0) {
                const training = readTraining(world, seat);
                const boost = activeBoost(world.get(seat, DishBoost)!, tick);
                const next = applyTraining(training, TrainingAction.Snack, -1, undefined, 0, boost);
                if (next) {
                    world.storage(Inventory).crops.set(seat, inventory.crops - 1);
                    commitTraining(world, seat, plot, training, next);
                    grantPath(world, seat, "steward", 2, 5);
                }
            }
            continue;
        }
        if (Object.values(TrainingAction).some((id) => id === action)) {
            const training = readTraining(world, seat);
            const boost = activeBoost(world.get(seat, DishBoost)!, tick);
            const { x, z, zone } = world.get(seat, Avatar)!;
            const atmo = valleyAtmosphere(world.get(plot, Trail)!.clock);
            const nearbyWild = wildNear(zone, x, z, atmo.weather, atmo.time);
            let target = dx;
            if (action === TrainingAction.DistrictArena || action === TrainingAction.ClaimLegendary) {
                const venue = nearbyArena({ zone, x, z });
                if (!venue || (venue.pavilion && !world.get(plot, TownState)!.pavilion)) continue;
                if (venue.rule === "legendary") {
                    const { market, ferry } = world.get(plot, Trail)!;
                    if (!valleyAccess(world.get(plot, Story)!, market, ferry, training.roster)[venue.gate]) continue;
                }
                target = venue.mode;
            }
            if (action === TrainingAction.CatchCharm) {
                const charm = CATCH_CHARMS[dx!];
                if (!charm || getPacked(inventory.charmBag, dx!) <= 0) continue;
                const next = applyTraining(training, TrainingAction.Catch, nearbyWild, undefined, charm.bonus, boost);
                if (next) {
                    world.storage(Inventory).charmBag.set(seat, addPacked(inventory.charmBag, dx!, -1));
                    commitTraining(world, seat, plot, training, next);
                }
                continue;
            }
            const next = applyTraining(training, action!, nearbyWild, target, 0, boost, atmo.weather);
            if (next) {
                const lesson = resolvedLesson(world.get(plot, Story)!.stage, training, action!, next);
                if (lesson) {
                    const { lessons } = world.get(plot, School)!;
                    if (lessons && !(lessons & lesson.bit)) world.storage(School).lessons.set(plot, lessons | lesson.bit);
                }
                if (commitTraining(world, seat, plot, training, next) && zone === Zone.Willowbank) {
                    const market = world.get(plot, Trail)!.market;
                    if (!(market & Market.Trial)) world.storage(Trail).market.set(plot, market | Market.Trial);
                }
            }
            continue;
        }
        if (battle.result === Result.Active) continue;
        if (action === Action.Breed) { applyBreed(world, seat, tick, dx!, dz!); continue; }
        if (action === Action.BondMoment) { applyBondMoment(world, seat, plot, tick, dx!); continue; }
        applyValleyAction(world, seat, plot, tick, operation.values, operation.id);
    }
}

/**
 * Store the next training state and update the follower when it changes. On a victory, grant Tactician
 * points and the Tactician world-event XP. Returns true when this step won the bout.
 */
function commitTraining(world: World, seat: number, plot: number, before: Training, next: Training) {
    // Every accepted acquisition appends one entry and draws once from the normal catch stream.
    if (next.caughtTotal > before.caughtTotal && rollShiny("catch", nextCreatureRoll(world), currentShinyBonus(world, seat, plot))) {
        const entries = next.roster.entries.slice();
        entries[entries.length - 1] = { ...entries.at(-1)!, shiny: true };
        next = { ...next, roster: { ...next.roster, entries } };
    }
    const won = next.result === Result.Won && before.result === Result.Active;
    if (won) {
        const bonus = worldEventBonus(world.get(seat, PlayerStats)!, "tactician");
        const rewarded = { ...next, roster: grantCreatureXp(next.roster, bonus) };
        next = { ...rewarded, rewardXp: next.rewardXp + xpFor(rewarded) - xpFor(next) };
    }
    writeTraining(world, seat, before, next);
    if (won) grantPath(world, seat, "tactician", next.arenaMode ? 5 : 3, 15);
    return won;
}
