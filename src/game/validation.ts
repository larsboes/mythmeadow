import { HOME_WARDROBE, isCharacter, isWardrobe } from "../domain/characters";
import { ROSTER_CAP } from "../domain/creature-roster";
import { DISHES } from "../domain/dishes";
import { Ferry } from "../domain/ferry-quest";
import { DECOR_ITEMS, GARDEN_PLOTS, SEEDS, TOWN_BUILDINGS, VALLEY_NPCS } from "../domain/map";
import { isLegendarySpecies } from "../domain/legendary";
import { isPersonalProgress } from "../domain/personal-save";
import { isPickupMask } from "../domain/pickups";
import { species, TrainingAction } from "../domain/progression";
import { Channel, Form, Stage, StoryAction } from "../domain/story";
import { CHARM_SLOTS } from "../domain/valley-items";
import { Market } from "../domain/valley-events";
import { districts } from "../domain/valley-map";
import { willowMomentCount } from "../domain/willowbank-visits";
import { Action } from "./schema";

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
    if (action === Action.Ferry) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! <= 4;
    if (action === Action.Travel || action === Action.Ping) {
        return record.values.length === 2 && Number.isInteger(dx) && districts[dx!] !== undefined;
    }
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
        const [, ...values] = record.values;
        if (values.some((v) => !Number.isInteger(v) || v < 0)) return false;
        if (values.length === 15) return true;
        const [market, stage, channel, form, experience, proposal, harvested, ferry, pickups, cottage] = values.slice(15);
        return (values.length === 22 || (values.length === 23 && ferry! <= Ferry.Ridge) ||
            (values.length === 24 && ferry! <= Ferry.Ridge && isPickupMask(pickups!)) ||
            (values.length === 25 && ferry! <= Ferry.Ridge && isPickupMask(pickups!) && cottage! <= 1)) &&
            market! <= Market.Open && stage! <= Stage.Complete &&
            channel! <= Channel.Farm && form! <= Form.Rainmantle && experience! <= 3 &&
            proposal! <= Channel.Farm && harvested! <= 1;
    }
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
    if (action === Action.PlaceDecor) return record.values.length === 2 && Number.isInteger(dx) && dx! >= 0 && dx! < DECOR_ITEMS.length;
    return (action === Action.Move || action === Action.Run) && record.values.length === 3 &&
        Number.isInteger(dx) && Number.isInteger(dz) && Math.abs(dx!) + Math.abs(dz!) === 1;
}
