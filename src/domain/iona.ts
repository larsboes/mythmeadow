import { journalEntries, Stage, storyBeat, type StoryContext, type StoryState } from "./story";

export const IONA_LINE_BYTES = 320;

export type IonaMemory = {
    scene: string;
    facts: string[];
};

export type IonaWriter = (memory: IonaMemory, signal: AbortSignal) => Promise<string | undefined>;

export function ionaMemory(story: StoryState, context?: StoryContext): IonaMemory | undefined {
    if (story.stage !== Stage.Morning && story.stage !== Stage.Evolved && story.stage !== Stage.Complete)
        return undefined;
    const facts = journalEntries(story);
    if (context?.path && context.path !== "Balanced") facts.push(`The traveler favors the ${context.path} path.`);
    if (context?.townCount) facts.push(`The valley has ${context.townCount} newly built town structures.`);
    if (context?.partnerName) facts.push(`${context.partnerName} is their chosen partner.`);
    return {
        scene: storyBeat(story, false, true, context).line,
        facts,
    };
}

const welcomesByPath: Readonly<Record<string, string>> = {
    Steward: "There are bowls on the step if you're bringing anything in from the garden. I left one out for seeds.",
    Tactician: "I laid a dry towel over the bench. Your companion looks like they're getting used to being the brave one.",
    Explorer: "The old map is still on my table. Come put a pebble on the first place you'd take me.",
    Patron: "The lane hasn't sounded this busy in years. Leave the latch open when you come in; I don't think you'll be the last visitor.",
};

/** A personal welcome stays on the player's device, separate from the optional shared AI aside. */
export function ionaWelcome(story: StoryState, facts: { bistro: boolean; marketOpen: boolean; bond: number; path: string }) {
    if (story.stage !== Stage.Complete) return undefined;
    if (facts.bond >= 60 && facts.bistro) return "I asked them to save a corner table at the tea house. We can trade stories there once the kettles are on.";
    if (facts.marketOpen) return "I saw lamplight across the creek last night and almost went down to see. Save me a little space in the court next time you go.";
    return welcomesByPath[facts.path];
}

export function cleanIonaLine(value: unknown): string | undefined {
    if (typeof value !== "string" || !value.isWellFormed() || /[<>\p{C}]/u.test(value))
        return undefined;
    const line = value.trim().replace(/\s+/g, " ");
    if (!line || new TextEncoder().encode(line).length > IONA_LINE_BYTES) return undefined;
    return line;
}
