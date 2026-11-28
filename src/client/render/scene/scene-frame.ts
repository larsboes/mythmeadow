import type { FelledTree } from "../../../domain/grove";
import type { Tile } from "../../../domain/map";
import type { StoryState } from "../../../domain/story";
import type { ValleyAccess } from "../../../domain/valley-map";
import type { ValleyTime, ValleyWeather } from "../../../domain/valley-events";
import type { PlayerPosition } from "../../../game/farm";
import type { FarmView, SceneState, TownFlags } from "./projection";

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
    forage: number;
    town: TownFlags;
    time: ValleyTime;
    weather: ValleyWeather;
    retro: boolean;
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
 * Copy a frame into the scene state. Reports whether anything that paints changed, whether the
 * player crossed into another district, and whether the crop hover must clear.
 */
export function applySceneFrame(state: SceneState, frame: SceneFrame, now: number) {
    let changed = false;
    let clearHover = false;
    if (state.timeMode !== frame.time || state.weatherMode !== frame.weather || state.retroMode !== frame.retro ||
        state.market !== frame.market || state.ferry !== frame.ferry || !sameTown(state.town, frame.town)) {
        if (state.timeMode !== frame.time) {
            state.previousTime = state.timeMode;
            state.timeMode = frame.time;
            state.timeChangedAt = now;
        }
        state.weatherMode = frame.weather;
        state.retroMode = frame.retro;
        state.market = frame.market;
        state.ferry = frame.ferry;
        state.town = { ...frame.town };
        changed = true;
    }
    const crossed = state.zone !== frame.zone;
    if (crossed) {
        state.zone = frame.zone;
        changed = clearHover = true;
    }
    if (state.discovered !== frame.discovered || state.collectedForage !== frame.forage ||
        state.pickups !== frame.pickups || !sameFelled(state.felled, frame.felled) ||
        !sameValues(frame.garden, state.garden) || !sameValues(frame.decor, state.decor)) {
        state.discovered = frame.discovered;
        state.collectedForage = frame.forage;
        state.pickups = frame.pickups;
        state.felled = frame.felled.slice();
        state.garden = frame.garden.slice();
        state.decor = frame.decor.slice();
        changed = true;
    }
    if (state.view !== frame.view || state.ownSlot !== frame.localSlot || state.canReachCrop !== frame.inReach ||
        state.marker !== frame.marker || !sameStory(state.story, frame.story)) {
        state.story = frame.story;
        state.marker = frame.marker;
        state.view = frame.view;
        state.ownSlot = frame.localSlot;
        state.canReachCrop = frame.inReach;
        changed = true;
        clearHover ||= state.view !== "ready" || !state.canReachCrop;
    }
    return { changed, crossed, clearHover };
}
