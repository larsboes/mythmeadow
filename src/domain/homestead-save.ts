import { validSchool } from "./school";
import { validSupper } from "./supper";
import { validBell } from "./bell";
import { Ferry } from "./ferry-quest";
import { isPickupMask } from "./pickups";
import { Channel, Form, Stage, type StoryState } from "./story";
import { Market } from "./valley-events";

type Homestead = {
    version: 2;
    garden: number[];
    decor: number[];
    town: { bistro: number; atelier: number; greenhouse: number; pavilion: number; cottage?: number };
    discovered: number;
    collectedForage: number;
    market: number;
    ferry?: number;
    bellClues?: number;
    bellSite?: number;
    callPending?: number;
    supper?: number;
    supperSpot?: number;
    lessons?: number;
    practiced?: number;
    pinnedLesson?: number;
    /** Opened overworld pickups, one bit per `PICKUPS` entry. */
    pickups?: number;
    story: StoryState;
    harvested: boolean;
};

/**
 * The order `homesteadIntent` emits. Saves store these values by position, so append new fields
 * at the end and never reorder or remove one. Legacy saves stop after `collectedForage`.
 */
export const homesteadFields = [
    "p0", "p1", "p2", "p3", "p4", "d0", "d1", "d2", "d3",
    "bistro", "atelier", "greenhouse", "pavilion", "discovered", "collectedForage",
    "market", "stage", "channel", "form", "experience", "proposal", "harvested",
    "ferry", "pickups", "cottage", "bellClues", "bellSite", "callPending", "supper", "supperSpot",
    "lessons", "practiced", "pinnedLesson",
] as const;

type HomesteadField = (typeof homesteadFields)[number];

/** Read a `homesteadIntent` array by name. Fields an older save lacks are absent. */
export function decodeHomestead(values: readonly number[]): Partial<Record<HomesteadField, number>> {
    return Object.fromEntries(homesteadFields.flatMap((field, index) =>
        values[index] === undefined ? [] : [[field, values[index]]])) as Partial<Record<HomesteadField, number>>;
}

export function saveHomestead(state: Omit<Homestead, "version">): Homestead {
    const { garden, decor, town, discovered, collectedForage, market, ferry, pickups, story, harvested } = state;
    const { bellClues, bellSite, callPending, supper, supperSpot, lessons, practiced, pinnedLesson } = state;
    return { version: 2, garden, decor, town, discovered, collectedForage, market, ferry, pickups, story, harvested,
        bellClues, bellSite, callPending, supper, supperSpot, lessons, practiced, pinnedLesson };
}

const isSaveWord = (value: unknown): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;

/** Check plain or checkpoint-wrapped LoadHomestead progress before the room applies it. */
export function isHomesteadProgress(values: readonly number[]): boolean {
    if (values.length !== 15 && (values.length < 22 || values.length > homesteadFields.length)) return false;
    for (const value of values) {
        if (!isSaveWord(value)) return false;
    }
    if (values.length === 15) return true;
    const [market, stage, channel, form, experience, proposal, harvested, ferry = 0, pickups = 0, cottage = 0,
        clues = 0, site = 0, pending = 0, supper = 0, supperSpot = 0, lessons = 0, practiced = 0, pinnedLesson = 0] = values.slice(15);
    const story = { stage: stage!, channel: channel!, form: form!, experience: experience!, proposal: proposal! };
    return (values.length <= 25 || values.length === 28 || values.length === 30 || values.length === 33) &&
        validSchool(stage!, { lessons, practiced, pinnedLesson }) &&
        validSupper({ story, market: market!, ferry, supper, supperSpot }) &&
        ferry <= Ferry.Ridge && isPickupMask(pickups) && cottage <= 1 && validBell(stage!, clues, site, pending) &&
        market! <= Market.Open && stage! <= Stage.Complete &&
        channel! <= Channel.Farm && form! <= Form.Rainmantle && experience! <= 3 &&
        proposal! <= Channel.Farm && harvested! <= 1;
}

export function homesteadIntent(value: unknown): number[] | undefined {
    const numberArray = (entries: unknown, count: number): entries is number[] =>
        Array.isArray(entries) && entries.length === count && entries.every(isSaveWord);
    if (numberArray(value, 15)) return value;
    if (!value || typeof value !== "object") return;
    const save = value as Partial<Homestead>;
    if (save.version !== 2 || !numberArray(save.garden, 5) || !numberArray(save.decor, 4) ||
        !save.town || !save.story || typeof save.harvested !== "boolean") return;
    const { bistro, atelier, greenhouse, pavilion, cottage } = save.town;
    const { stage, channel, form, experience, proposal } = save.story;
    const { ferry, pickups } = save;
    if ((ferry !== undefined && !isSaveWord(ferry)) || (pickups !== undefined && !isPickupMask(pickups)) ||
        (cottage !== undefined && !isSaveWord(cottage))) return;
    const base = [...save.garden, ...save.decor, bistro, atelier, greenhouse, pavilion, save.discovered,
        save.collectedForage, save.market, stage, channel, form, experience, proposal, Number(save.harvested)];
    // A story arc saves all of its words or none of them.
    const stories = [
        [save.bellClues, save.bellSite, save.callPending],
        [save.supper, save.supperSpot],
        [save.lessons, save.practiced, save.pinnedLesson],
    ];
    if (stories.some(words => words.some(word => word !== undefined) && !words.every(isSaveWord))) return;
    // Arcs in `homesteadFields` order. They can start in any order, so the tail stops after the last
    // started arc and pads earlier slots with zero without starting those stories.
    const arcs = [
        { words: [ferry], started: ferry !== undefined },
        { words: [pickups], started: Boolean(pickups) },
        { words: [cottage], started: Boolean(cottage) },
        ...stories.map(words => ({ words, started: words.some(Boolean) })),
    ];
    const saved = arcs.slice(0, arcs.findLastIndex(arc => arc.started) + 1);
    const tail = saved.flatMap(arc => arc.words.map(word => word ?? 0));
    const entries = [...base, ...tail];
    return numberArray(entries, base.length + tail.length) ? entries : undefined;
}
