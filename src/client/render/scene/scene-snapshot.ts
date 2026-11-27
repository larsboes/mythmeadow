import type { Tile } from "../../../domain/map";
import type { StoryState } from "../../../domain/story";
import type { ValleyTime, ValleyWeather } from "../../../domain/valley-events";
import type { PlayerPosition } from "../../../server/room/schema";
import type { FarmView, TownFlags } from "./projection";

/** Confirmed room state projected onto the scene; no DOM or save concerns cross this boundary. */
export type SceneSnapshot = Readonly<{
    view: FarmView;
    players: readonly PlayerPosition[];
    localSlot: number;
    canReachCrop: boolean;
    story: StoryState;
    marker?: Tile;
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
}>;
