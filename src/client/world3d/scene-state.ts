import type { FloatingPopup } from "./popups";
import type { FelledTree } from "../../domain/grove";
import type { Tile } from "../../domain/map";
import type { StoryState } from "../../domain/story";
import type { ValleyTime, ValleyWeather } from "../../domain/valley-events";
import { standingLevel } from "../../domain/terrain/grid";
import { spanAt } from "../../domain/terrain/spans";
import { districts } from "../../domain/valley-map";
import type { AvatarTrack } from "./avatar-motion";

export type FarmView = "preview" | "ready" | "harvested";
export type TownFlags = { bistro: number; atelier: number; greenhouse: number; pavilion: number; cottage?: number };

/** Lift units per terrace level. Avatar tracks store lift in these units, and the 3D world divides by it. */
export const LEVEL_HEIGHT = 22;

/** What the 3D world reads every frame: room state, avatar tracks and the local prediction. */
export type SceneState = {
    motion: Pick<MediaQueryList, "matches">;
    avatars: Map<number, AvatarTrack>;
    movePreview?: AvatarTrack;
    zone: number;
    story?: StoryState;
    marker?: Tile;
    discovered: number;
    garden: number[];
    decor: number[];
    showcaseSlot?: number;
    lessons: number;
    supper: number;
    supperSpot: number;
    supperProposal: number;
    bellSite: number;
    homeEcho?: string;
    collectedForage: number;
    pickups: number;
    felled: FelledTree[];
    popups: FloatingPopup[];
    town: TownFlags;
    timeMode: ValleyTime;
    weatherMode: ValleyWeather;
    market: number;
    ferry: number;
    view: FarmView;
    ownSlot?: number;
    canReachCrop: boolean;
};

/** Track the local camera follows, including an unconfirmed step. */
export function cameraAvatar(state: Pick<SceneState, "movePreview" | "ownSlot" | "avatars">) {
    return state.movePreview ?? (state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot));
}

/** Standing lift of a district tile. Stairs count half a level. */
export function groundHeight(zone: number, x: number, z: number) {
    const tile = districts[zone]?.tile(Math.floor(x), Math.floor(z));
    return standingLevel(tile) * LEVEL_HEIGHT;
}

/** Standing lift of a walker: a rope-bridge deck's level, or the ground below it. */
export function standHeight(position: { zone: number; x: number; z: number; deck?: number }) {
    const span = position.deck ? spanAt(districts[position.zone]?.spans ?? [], position.x, position.z) : undefined;
    return span ? span.level * LEVEL_HEIGHT : groundHeight(position.zone, position.x, position.z);
}

/** The local seat draws its unconfirmed step. Other seats draw their confirmed track. */
export function displayAvatar(state: Pick<SceneState, "movePreview" | "ownSlot">, slot: number, track: AvatarTrack) {
    return slot === state.ownSlot ? state.movePreview ?? track : track;
}
