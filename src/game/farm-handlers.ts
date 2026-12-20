import { GardenStage, gardenGrowth, gardenSeed, gardenValue } from "../domain/garden";
import { encodeDecor, gardenPlotNear, isNearCrop, markDecor } from "../domain/map";
import { Channel, Form, Stage, StoryAction, storyChoices } from "../domain/story";
import { supperHarvest } from "../domain/supper";
import { seedCount } from "../domain/valley-items";
import { worldEventBonus } from "../domain/valley-events";
import { changeSeeds, PLOT_KEYS } from "./garden-state";
import { Action, Avatar, DECOR_KEYS, DecorState, GardenPlots, Inventory, PlayerStats, Plot, Showcase, Story, Supper, TownState } from "./schema";
import { grantPath, type ValleyContext, type ValleyHandler } from "./valley-context";

// `toolUse` is `tick * 4 + tool` (1 plant, 2 water, 3 harvest or chop) for client animation.
const ripe = (value: number) => gardenGrowth(value) === GardenStage.Ripe;

/** Home Farm actions. They run only while the player stands on the farm. */
export const farmHandlers: Partial<Record<number, ValleyHandler>> = {
    [Action.Plant]: ({ world, seat, plot, tick, dx, dz, x, z, inventory }) => {
        const key = PLOT_KEYS[dx];
        const stock = seedCount(inventory, dz);
        if (!key || gardenPlotNear(x, z) !== dx || world.get(plot, GardenPlots)![key] !== 0 || stock <= 0) return;
        if (Number.isFinite(stock)) changeSeeds(world, seat, dz, -1);
        world.storage(GardenPlots)[key].set(plot, gardenValue(dz, GardenStage.Planted));
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 1);
    },
    [Action.Water]: ({ world, seat, plot, tick, dx, x, z }) => {
        const key = PLOT_KEYS[dx];
        const value = key ? world.get(plot, GardenPlots)![key] : 0;
        if (!key || gardenPlotNear(x, z) !== dx || value <= 0 || gardenGrowth(value) >= GardenStage.Ripe) return;
        world.storage(GardenPlots)[key].set(plot, gardenValue(gardenSeed(value), GardenStage.Ripe));
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 2);
    },
    [Action.HarvestPlot]: ({ world, seat, plot, tick, dx, x, z, inventory }) => {
        const key = PLOT_KEYS[dx];
        if (!key || gardenPlotNear(x, z) !== dx || !ripe(world.get(plot, GardenPlots)![key])) return;
        const yieldAmount = (world.get(plot, TownState)!.greenhouse ? 2 : 1) +
            worldEventBonus(world.get(seat, PlayerStats)!, "steward");
        world.storage(GardenPlots)[key].set(plot, 0);
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 3);
        world.storage(Inventory).crops.set(seat, inventory.crops + yieldAmount);
        const { supper } = world.get(plot, Supper)!;
        const next = supperHarvest(supper);
        if (next !== supper) world.storage(Supper).supper.set(plot, next);
        grantPath(world, seat, "steward", 3, 12);
    },
    [Action.PlaceDecor]: ({ world, plot, dx, x, z }) => {
        const word = encodeDecor(dx, x, z);
        if (word === undefined) return;
        const decor = world.get(plot, DecorState)!;
        const free = DECOR_KEYS.find((k) => decor[k] === 0) ?? DECOR_KEYS[0];
        const mark = world.get(plot, Showcase);
        if (mark && DECOR_KEYS[mark.slot] === free) world.remove(plot, Showcase);
        world.storage(DecorState)[free].set(plot, word);
    },
    [Action.ShowDecor]: ({ world, seat, plot, tick, dx: slot, dz: word }) => {
        const key = DECOR_KEYS[slot];
        if (!key) return;
        const mark = markDecor(slot, world.get(plot, DecorState)![key], word, world.get(seat, Avatar)!.appearance, tick);
        if (mark) world.add(plot, Showcase, mark);
    },
    [Action.Harvest]: ({ world, seat, plot, tick, x, z }) => {
        if (!isNearCrop(x, z) || world.get(plot, Plot)!.harvested) return;
        world.storage(Plot).harvested.set(plot, 1);
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 3);
        world.storage(Inventory).crops.set(seat, 1);
    },
};

/** Advance the shared chapter when the action is one of the story choices open to this player. */
export function applyStoryAction({ world, seat, plot, action, x, z, inventory, story }: ValleyContext) {
    if (!storyChoices(story, x, z, inventory.crops).some((entry) => entry.id === action && entry.enabled)) return;
    const state = world.storage(Story);
    switch (action) {
        case StoryAction.Talk: state.stage.set(plot, Stage.Tracks); break;
        case StoryAction.Tracks: state.stage.set(plot, Stage.Offering); break;
        case StoryAction.Offer:
            world.storage(Inventory).crops.set(seat, 0);
            state.stage.set(plot, Stage.Waiting);
            break;
        case StoryAction.Clearing:
        case StoryAction.Farm:
            state.proposal.set(plot, action === StoryAction.Clearing ? Channel.Clearing : Channel.Farm);
            break;
        case StoryAction.ConfirmWater:
            state.channel.set(plot, story.proposal);
            state.stage.set(plot, Stage.Dusk);
            break;
        case StoryAction.Rest: state.stage.set(plot, Stage.Morning); break;
        case StoryAction.SeeMorning: state.stage.set(plot, Stage.Bond); break;
        case StoryAction.ScoutReeds: state.experience.set(plot, story.experience | 1); break;
        case StoryAction.TendBeds: state.experience.set(plot, story.experience | 2); break;
        case StoryAction.Reedwake:
        case StoryAction.Rainmantle:
            state.form.set(plot, action === StoryAction.Reedwake ? Form.Reedwake : Form.Rainmantle);
            state.stage.set(plot, Stage.Evolved);
            break;
        case StoryAction.UseGift: state.stage.set(plot, Stage.Complete); break;
    }
}
