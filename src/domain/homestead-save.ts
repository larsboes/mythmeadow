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
    const bell = [save.bellClues, save.bellSite, save.callPending];
    if (bell.some(word => word !== undefined) && !bell.every(isSaveWord)) return;
    const supper = [save.supper, save.supperSpot];
    if (supper.some(word => word !== undefined) && !supper.every(isSaveWord)) return;
    const school = [save.lessons, save.practiced, save.pinnedLesson];
    if (school.some(word => word !== undefined) && !school.every(isSaveWord)) return;
    // Arcs can start in any order. Pad earlier slots without starting those stories.
    const arcs = [ferry ?? 0, pickups ?? 0, cottage ?? 0, ...bell.map(word => word ?? 0)];
    const tail = school.some(Boolean) ? [...arcs, ...supper.map(word => word ?? 0), ...school]
        : supper.some(Boolean) ? [...arcs, ...supper]
        : bell.some(Boolean) ? [ferry ?? 0, pickups ?? 0, cottage ?? 0, ...bell]
        : cottage ? [ferry ?? 0, pickups ?? 0, cottage]
        : pickups ? [ferry ?? 0, pickups]
        : ferry !== undefined ? [ferry] : [];
    const entries = [...base, ...tail];
    return numberArray(entries, base.length + tail.length) ? entries : undefined;
}
