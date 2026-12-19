import type { Tile } from "../../domain/map";
import { Channel, FARM_CHANNEL, Form, REED_BANK, Stage, type StoryState } from "../../domain/story";

/** A tile of the water route the chapter fed overnight, and whether the water runs along x. */
type FedBank = { readonly tile: Tile; readonly alongX: boolean };

const route = (tiles: readonly Tile[], alongX: boolean): readonly FedBank[] => tiles.map((tile) => ({ tile, alongX }));

// The chapter owns these two water routes.
const clearingBanks = route([REED_BANK, [7, 5], [7, 6]], false);
const farmBanks = route([FARM_CHANNEL, [5, 5]], true);

/** The banks of the channel that received water overnight. */
export function farmFedBanks(story: Pick<StoryState, "stage" | "channel"> | undefined): readonly FedBank[] {
    if (!story || story.stage < Stage.Morning) return [];
    if (story.channel === Channel.Clearing) return clearingBanks;
    if (story.channel === Channel.Farm) return farmBanks;
    return [];
}

/** Locates the unevolved companion at the bank that received water. */
export function rillkinBank(story: StoryState | undefined): Tile | undefined {
    if (!story || story.form !== Form.Rillkin || story.stage < Stage.Morning || story.stage >= Stage.Evolved) return;
    if (story.channel === Channel.Clearing) return REED_BANK;
    if (story.channel === Channel.Farm) return FARM_CHANNEL;
}
