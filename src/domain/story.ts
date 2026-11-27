import { CROP_TILE, type Tile } from "./map";

export const IONA = [2, 3] as const;
export const TRACKS = [5, 3] as const;
export const OFFERING_STONE = [6, 2] as const;
export const SLUICE = [7, 3] as const;
export const REED_BANK = [7, 4] as const;
export const FARM_CHANNEL = [4, 5] as const;
export const DRY_BED = [4, 6] as const;
export const CROSSING = [8, 4] as const;

export const Stage = {
    Arrival: 0, Tracks: 1, Offering: 2, Waiting: 3, Sluice: 4,
    Dusk: 5, Morning: 6, Bond: 7, Evolved: 8, Complete: 9,
} as const;
export const Channel = { Dry: 0, Clearing: 1, Farm: 2 } as const;
export const Form = { Rillkin: 0, Reedwake: 1, Rainmantle: 2 } as const;
export const StoryAction = {
    Talk: 2, Tracks: 3, Offer: 4, Clearing: 5, Farm: 6, Rest: 7, SeeMorning: 8,
    ScoutReeds: 9, TendBeds: 10, Reedwake: 11, Rainmantle: 12, UseGift: 13, ConfirmWater: 14,
} as const;

type ActionId = typeof StoryAction[keyof typeof StoryAction];
export type StoryState = { stage: number; channel: number; form: number; experience: number; proposal: number };
export type StoryChoice = { id: ActionId; label: string; enabled: boolean };
type StoryBeat = { speaker: string; line: string; objective: string; marker?: Tile };

export function distance(x: number, z: number, tile: Tile) {
    return Math.abs(x - tile[0]) + Math.abs(z - tile[1]);
}

export function storyChoices(story: StoryState, x: number, z: number, crops: number): StoryChoice[] {
    const near = (tile: Tile) => distance(x, z, tile) <= 1;
    const choice = (id: ActionId, label: string, enabled: boolean) => ({ id, label, enabled });
    switch (story.stage) {
        case Stage.Arrival: return [choice(StoryAction.Talk, "Talk to Iona", near(IONA))];
        case Stage.Tracks: return [choice(StoryAction.Tracks, "Examine tracks", near(TRACKS))];
        case Stage.Offering: return [
            choice(StoryAction.Offer, "Leave the golden crop", crops > 0 && near(OFFERING_STONE)),
        ];
        case Stage.Sluice: return [
            choice(StoryAction.Clearing, "Water the clearing", near(SLUICE)),
            choice(StoryAction.Farm, "Water the farm", near(SLUICE)),
            choice(StoryAction.ConfirmWater, "Confirm channel", near(SLUICE) && story.proposal !== Channel.Dry),
        ];
        case Stage.Dusk: return [choice(StoryAction.Rest, "Rest until morning", near(IONA))];
        case Stage.Morning: return [
            choice(StoryAction.SeeMorning, "Inspect the new channel", near(
                story.channel === Channel.Clearing ? REED_BANK : FARM_CHANNEL,
            )),
        ];
        case Stage.Bond: return [
            choice(StoryAction.ScoutReeds, "Practice wading", near(REED_BANK) && !(story.experience & 1)),
            choice(StoryAction.TendBeds, "Practice carrying water", near(FARM_CHANNEL) && !(story.experience & 2)),
            choice(StoryAction.Reedwake, "Evolve into Reedwake", Boolean(story.experience & 1)),
            choice(StoryAction.Rainmantle, "Evolve into Rainmantle", Boolean(story.experience & 2)),
        ];
        case Stage.Evolved: return [
            choice(StoryAction.UseGift, story.form === Form.Reedwake ? "Lay a reed crossing" : "Water the dry bed",
                near(story.form === Form.Reedwake ? REED_BANK : DRY_BED)),
        ];
        default: return [];
    }
}

export type StoryContext = { path?: string; townCount?: number; partnerName?: string };

export function storyBeat(story: StoryState, hasCrop: boolean, harvested: boolean, context?: StoryContext): StoryBeat {
    const clearing = story.channel === Channel.Clearing;
    switch (story.stage) {
        case Stage.Arrival: return { speaker: "Iona", line: "You made it. The old spring still runs, but the south channel is dry.", objective: "Find Iona outside the cottage.", marker: IONA };
        case Stage.Tracks: return { speaker: "Iona", line: "Something left wet tracks by the old sluice. Take a golden crop. The little things here notice who brings food.", objective: "Look for wet tracks east of the path.", marker: TRACKS };
        case Stage.Offering: return { speaker: "You notice", line: "Three wet toes, a tail mark, then nothing. Something is watching the flat stone from the reeds.", objective: hasCrop ? "Leave the golden crop on the flat stone." : harvested ? "Ask the friend carrying the crop to bring it to the flat stone." : "Harvest the golden crop and bring it to the flat stone.", marker: harvested ? OFFERING_STONE : CROP_TILE };
        case Stage.Waiting: return { speaker: "The clearing", line: "Two bright eyes peek out. The little creature won't come closer while anyone is beside the stone.", objective: "Everyone step back from the flat stone.", marker: OFFERING_STONE };
        case Stage.Sluice: return { speaker: "Iona", line: "A rillkin! It's leading you to the gate. There's water for one channel tonight. The clearing could open an old trail. The farm could grow enough to trade.", objective: story.proposal === Channel.Dry ? "Meet at the sluice and propose a channel." :
            story.proposal === Channel.Clearing ? "Proposed for tonight: water the clearing. Confirm when your friends are ready." :
            "Proposed for tonight: water the farm. Confirm when your friends are ready.", marker: SLUICE };
        case Stage.Dusk: return { speaker: "Iona", line: clearing ? "Let's see what comes back to the reeds by morning." : "The beds should be wet by sunup. We might have something to take to market.", objective: "Return to the cottage and rest.", marker: IONA };
        case Stage.Morning: return { speaker: "The next morning", line: clearing ? "Water threads into the clearing. Fresh tracks end at the far bank." : "The farm channel is flowing. Iona has left a delivery marker beside the beds.", objective: "Go see where the water went.", marker: clearing ? REED_BANK : FARM_CHANNEL };
        case Stage.Bond: return { speaker: "Iona", line: story.experience ? "Look at your rillkin. It's starting to take after the places you've shown it." : "A rillkin remembers what it learns with you. Try helping it wade at the reeds or carry water by the beds.", objective: "Practice at the reed bank or farm channel. Then choose a form.", marker: story.experience ? undefined : clearing ? REED_BANK : FARM_CHANNEL };
        case Stage.Evolved: return { speaker: "Iona", line: story.form === Form.Reedwake ? "Those feet are made for the banks. Let's see if it can make a way across." : "Look at its crest. It hasn't spilled a drop. Show it the dry bed.", objective: story.form === Form.Reedwake ? "Use Reedwake's gift at the reed bank." : "Use Rainmantle's gift at the dry bed.", marker: story.form === Form.Reedwake ? REED_BANK : DRY_BED };
        default: {
            const base = story.form === Form.Reedwake ? "Reedwake made a crossing. On the far bank, a carved marker points toward the old shrine." : "Rainmantle watered the far beds. Iona has a delivery ready for the settlement upstream.";
            const pathNote = context?.path && context.path !== "Balanced" ? ` Your ${context.path} reputation echoes through the valley.` : "";
            const townNote = context?.townCount ? ` (${context.townCount} town landmarks raised.)` : "";
            const partnerNote = context?.partnerName ? ` ${context.partnerName} walks beside you.` : "";
            return { speaker: "Valley journal", line: `${base}${pathNote}${townNote}${partnerNote}`, objective: "Chapter complete", marker: story.form === Form.Reedwake ? CROSSING : DRY_BED };
        }
    }
}

export function journalEntries(story: StoryState) {
    const entries: string[] = [];
    if (story.stage >= Stage.Sluice) entries.push("The rillkin accepted a golden crop and joined the farm.");
    if (story.channel !== Channel.Dry) entries.push(
        story.channel === Channel.Clearing ? "The group sent water into the clearing." : "The group sent water to the farm.",
    );
    if (story.stage >= Stage.Evolved) entries.push(story.form === Form.Reedwake ?
        "The rillkin evolved into Reedwake." : "The rillkin evolved into Rainmantle.");
    if (story.stage === Stage.Complete) entries.push(story.form === Form.Reedwake ?
        "A reed crossing now leads toward the shrine." : "The dry bed is watered and Iona has a delivery ready.");
    return entries;
}
