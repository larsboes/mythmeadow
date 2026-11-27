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

export function cleanIonaLine(value: unknown): string | undefined {
    if (typeof value !== "string" || !value.isWellFormed() || /[<>\p{C}]/u.test(value))
        return undefined;
    const line = value.trim().replace(/\s+/g, " ");
    if (!line || new TextEncoder().encode(line).length > IONA_LINE_BYTES) return undefined;
    return line;
}
