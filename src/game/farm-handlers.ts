import { gardenPlotNear, isNearCrop } from "../domain/map";
import { Channel, Form, Stage, StoryAction, storyChoices } from "../domain/story";
import { addPacked, getPacked } from "../domain/valley-items";
import { worldEventBonus } from "../domain/valley-events";
import { Action, Avatar, DecorState, GardenPlots, Inventory, PlayerStats, Plot, Story, TownState } from "./schema";
import { grantPath, type ValleyContext, type ValleyHandler } from "./valley-context";

const PLOT_KEYS = ["p0", "p1", "p2", "p3", "p4"] as const;
const DECOR_KEYS = ["d0", "d1", "d2", "d3"] as const;

/**
 * A garden plot value is `(seed + 1) * 10 + growth`: growth 1 is planted, 3 is watered and ripe.
 * `toolUse` is `tick * 4 + tool` (1 plant, 2 water, 3 harvest or chop) so clients can animate it.
 */
const ripe = (value: number) => value > 0 && value % 10 === 3;

/** Home Farm actions. They run only while the player stands on the farm. */
export const farmHandlers: Partial<Record<number, ValleyHandler>> = {
    [Action.Plant]: ({ world, seat, plot, tick, dx, dz, x, z, inventory }) => {
        const key = PLOT_KEYS[dx];
        const hasSeed = dz === 0 || getPacked(inventory.seedBag, dz) > 0;
        if (!key || gardenPlotNear(x, z) !== dx || world.get(plot, GardenPlots)![key] !== 0 || !hasSeed) return;
        if (dz > 0) world.storage(Inventory).seedBag.set(seat, addPacked(inventory.seedBag, dz, -1));
        world.storage(GardenPlots)[key].set(plot, (dz + 1) * 10 + 1);
        world.storage(Avatar).toolUse.set(seat, tick * 4 + 1);
    },
    [Action.Water]: ({ world, seat, plot, tick, dx, x, z }) => {
        const key = PLOT_KEYS[dx];
        const value = key ? world.get(plot, GardenPlots)![key] : 0;
        if (!key || gardenPlotNear(x, z) !== dx || value <= 0 || value % 10 >= 3) return;
        world.storage(GardenPlots)[key].set(plot, Math.floor(value / 10) * 10 + 3);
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
        grantPath(world, seat, "steward", 3, 12);
    },
    [Action.PlaceDecor]: ({ world, plot, dx, x, z }) => {
        const decor = world.get(plot, DecorState)!;
        const free = DECOR_KEYS.find((k) => decor[k] === 0) ?? "d0";
        world.storage(DecorState)[free].set(plot, (dx + 1) * 100 + x * 10 + z);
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
