import { lessonById } from "../domain/school";
import { validSupperAction } from "../domain/supper";
import { BellAction } from "../domain/bell";
import { HOME_WARDROBE, isCharacter, isWardrobe } from "../domain/characters";
import { ROSTER_CAP } from "../domain/creature-roster";
import { DISHES } from "../domain/dishes";
import { isHomesteadProgress } from "../domain/homestead-save";
import { decodeDecor, DECOR_ITEMS, GARDEN_PLOTS, SEEDS, TOWN_BUILDINGS, VALLEY_NPCS } from "../domain/map";
import { isLegendarySpecies } from "../domain/legendary";
import { isPersonalProgress } from "../domain/personal-save";
import { species, TrainingAction } from "../domain/progression";
import { StoryAction } from "../domain/story";
import { CHARM_SLOTS } from "../domain/valley-items";
import { districts } from "../domain/valley-map";
import { willowMomentCount } from "../domain/willowbank-visits";
import { isCheckpointPayload, readCheckpointPayload } from "./checkpoint";
import { Action, DECOR_KEYS } from "./schema";

const rosterSlot = (slot: number | undefined) => slot !== undefined && Number.isInteger(slot) && slot >= 0 && slot < ROSTER_CAP;

/** Validate an incoming Shallot client operation record before applying it to the room. */
export function validateFarmIntent(record: { kind: string; text?: string; values: number[] }): boolean {
    if (record.kind !== "operation" || record.text !== undefined) return false;
    const [action, dx, dz] = record.values;
    if (action === Action.Appearance) {
        const [, appearance, ...style] = record.values;
        return isCharacter(appearance) && isWardrobe(style);
    }
    if (action === Action.Restyle) {
        return Number.isInteger(dx) && dx! >= 0 && dx! <= HOME_WARDROBE && isWardrobe(record.values.slice(2));
    }
    if (action === Action.Breed) return record.values.length === 3 && rosterSlot(dx) && rosterSlot(dz) && dx !== dz;
    if (action === TrainingAction.Switch) return record.values.length === 2 && rosterSlot(dx);
    if (action === TrainingAction.Arena) {
        return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < species.length && !isLegendarySpecies(dx!);
    }
    if (action === TrainingAction.CatchCharm) {
        return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < CHARM_SLOTS;
    }
    if (Object.values(TrainingAction).some((id) => id === action)) return record.values.length === 1;
    if (action === Action.ProposeLesson || action === Action.PinLesson) {
        return record.values.length === 2 && Boolean(lessonById(dx!));
    }
    if (action === Action.StartBook) return record.values.length === 1;
    if (action === Action.Supper) return validSupperAction(dx!, record.values.slice(2));
    if (action === Action.Bell) return record.values.length === 2 && Object.values(BellAction).some(id => id === dx);
    if (action === Action.Ferry) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! <= 4;
    if (action === Action.Travel || action === Action.Ping) {
        return record.values.length === 2 && Number.isInteger(dx) && districts[dx!] !== undefined;
    }
    if (action === Action.VolunteerCrops) return record.values.length === 2 && (dx === 0 || dx === 1);
    if (action === Action.Donate || action === Action.Harvest || action === Action.Explore || action === Action.Forage ||
        action === Action.Fish || action === Action.FeedCompanion || action === Action.SellCrop ||
        action === Action.FulfillRequest || action === Action.BattleSnack ||
        action === Action.ChopTree || action === Action.OpenPickup ||
        Object.values(StoryAction).some((id) => id === action)) {
        return record.values.length === 1;
    }
    if (action === Action.CraftCharm) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < CHARM_SLOTS;
    if (action === Action.Cook || action === Action.ServeDish) {
        return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < DISHES.length;
    }
    if (action === Action.LoadProfile) return isPersonalProgress(record.values.slice(1));
    if (action === Action.BondMoment) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < willowMomentCount;
    if (action === Action.LoadHomestead) {
        const payload = record.values.slice(1);
        return isCheckpointPayload(payload) ? !!readCheckpointPayload(payload) : isHomesteadProgress(payload);
    }
    if (action === Action.DeclineMoveIn) return record.values.length === 1;
    if (action === Action.BuildTown) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < TOWN_BUILDINGS.length;
    if (action === Action.GiftNpc || action === Action.ChoosePartner) {
        return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < VALLEY_NPCS.length;
    }
    if (action === Action.Plant) {
        return record.values.length === 3 && Number.isInteger(dx) && dx! >= 0 && dx! < GARDEN_PLOTS.length &&
            Number.isInteger(dz) && dz! >= 0 && dz! < SEEDS.length;
    }
    if (action === Action.Water || action === Action.HarvestPlot) {
        return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < GARDEN_PLOTS.length;
    }
    if (action === Action.ShowDecor) {
        return record.values.length === 3 && Number.isInteger(dx) && dx! >= 0 && dx! < DECOR_KEYS.length && !!decodeDecor(dz!);
    }
    if (action === Action.PlaceDecor) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < DECOR_ITEMS.length;
    return (action === Action.Move || action === Action.Run) && record.values.length === 3 &&
        Number.isInteger(dx) && Number.isInteger(dz) && Math.max(Math.abs(dx!), Math.abs(dz!)) === 1;
}
