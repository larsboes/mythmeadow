import type { StoryState } from "./story";

type Homestead = {
    version: 2;
    garden: number[];
    decor: number[];
    town: { bistro: number; atelier: number; greenhouse: number; pavilion: number };
    discovered: number;
    collectedForage: number;
    market: number;
    ferry?: number;
    story: StoryState;
    harvested: boolean;
};

export function saveHomestead(state: Omit<Homestead, "version">): Homestead {
    const { garden, decor, town, discovered, collectedForage, market, ferry, story, harvested } = state;
    return { version: 2, garden, decor, town, discovered, collectedForage, market, ferry, story, harvested };
}

export function homesteadIntent(value: unknown): number[] | undefined {
    const numberArray = (entries: unknown, count: number): entries is number[] =>
        Array.isArray(entries) && entries.length === count &&
        entries.every((entry) => Number.isInteger(entry) && entry >= 0 && entry <= 0xffffffff);
    if (numberArray(value, 15)) return value;
    if (!value || typeof value !== "object") return;
    const save = value as Partial<Homestead>;
    if (save.version !== 2 || !numberArray(save.garden, 5) || !numberArray(save.decor, 4) ||
        !save.town || !save.story || typeof save.harvested !== "boolean") return;
    const { bistro, atelier, greenhouse, pavilion } = save.town;
    const { stage, channel, form, experience, proposal } = save.story;
    const entries = [...save.garden, ...save.decor, bistro, atelier, greenhouse, pavilion, save.discovered,
        save.collectedForage, save.market, stage, channel, form, experience, proposal, Number(save.harvested)];
    if (save.ferry !== undefined) entries.push(save.ferry);
    if (numberArray(entries, save.ferry === undefined ? 22 : 23)) return entries;
}
