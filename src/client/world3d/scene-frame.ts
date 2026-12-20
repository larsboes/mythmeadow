import type { FelledTree } from "../../domain/grove";
import type { Tile } from "../../domain/map";
import type { StoryState } from "../../domain/story";
import type { ValleyAccess } from "../../domain/valley-map";
import type { ValleyTime, ValleyWeather } from "../../domain/valley-events";
import type { PlayerPosition } from "../../game/farm";
import type { FarmView, SceneState, TownFlags } from "./scene-state";

/** What one room snapshot tells the scene. The session builds it; `mountFarmScene` applies it. */
export type SceneFrame = {
    view: FarmView;
    players: readonly PlayerPosition[];
    localSlot: number | undefined;
    inReach: boolean;
    story: StoryState | undefined;
    marker: Tile | undefined;
    zone: number;
    discovered: number;
    garden: readonly number[];
    decor: readonly number[];
    showcaseSlot?: number;
    lessons: number;
    supper: number;
    supperSpot: number;
    supperProposal: number;
    bellSite: number;
    homeEcho?: string;
    forage: number;
    town: TownFlags;
    time: ValleyTime;
    weather: ValleyWeather;
    market: number;
    ferry: number;
    access: ValleyAccess;
    pickups: number;
    felled: readonly FelledTree[];
};

const sameTown = (a: TownFlags, b: TownFlags) => a.bistro === b.bistro && a.atelier === b.atelier &&
    a.greenhouse === b.greenhouse && a.pavilion === b.pavilion && (a.cottage ?? 0) === (b.cottage ?? 0);

const sameFelled = (a: readonly FelledTree[], b: readonly FelledTree[]) =>
    a.length === b.length && a.every((tree, i) => tree.zone === b[i]!.zone && tree.index === b[i]!.index);

const sameValues = (a: readonly number[], b: readonly number[]) => a.every((value, i) => value === b[i]);

const sameStory = (a: StoryState | undefined, b: StoryState | undefined) => a?.stage === b?.stage &&
    a?.channel === b?.channel && a?.form === b?.form && a?.experience === b?.experience;

/**
 * Copy a frame into the scene state. Arrays and the town are copied only when they change, so the
 * 3D world can compare them by identity. Returns whether the player crossed into another district.
 */
export function applySceneFrame(state: SceneState, frame: SceneFrame) {
    state.timeMode = frame.time;
    state.weatherMode = frame.weather;
    state.market = frame.market;
    state.ferry = frame.ferry;
    if (!sameTown(state.town, frame.town)) state.town = { ...frame.town };
    const crossed = state.zone !== frame.zone;
    state.zone = frame.zone;
    state.discovered = frame.discovered;
    state.collectedForage = frame.forage;
    state.pickups = frame.pickups;
    if (!sameFelled(state.felled, frame.felled)) state.felled = frame.felled.slice();
    if (!sameValues(frame.garden, state.garden)) state.garden = frame.garden.slice();
    if (!sameValues(frame.decor, state.decor)) state.decor = frame.decor.slice();
    if (!sameStory(state.story, frame.story)) state.story = frame.story;
    state.marker = frame.marker;
    state.showcaseSlot = frame.showcaseSlot;
    state.lessons = frame.lessons;
    state.supper = frame.supper;
    state.supperSpot = frame.supperSpot;
    state.supperProposal = frame.supperProposal;
    state.bellSite = frame.bellSite;
    state.homeEcho = frame.homeEcho;
    state.view = frame.view;
    state.ownSlot = frame.localSlot;
    state.canReachCrop = frame.inReach;
    return crossed;
}
