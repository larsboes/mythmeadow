import type { AvatarSpriteSink } from "../avatar/avatar-sprites";
import type { SpriteAtlas } from "./gpu-atlas";
import type { Wardrobe } from "../../../domain/characters";
import type { Tile } from "../../../domain/map";
import type { StoryState } from "../../../domain/story";
import type { ValleyTime, ValleyWeather } from "../../../domain/valley-events";
import { worldTile } from "../../../domain/valley-map";
import { confirmedStepAnimationMs } from "../../movement-timing";
import { SX, SY, type Heading } from "./heading";

export { SX, SY } from "./heading";

export type Point = [number, number];
type Drawable = {
    depth: number;
    paint: () => void;
    sprites?: boolean;
    rasterSize?: number;
    revision?: () => number;
    atlasCache?: { key: object; revision?: () => number };
    atlasPaint?: (atlas: SpriteAtlas) => void;
};
export type DistrictDraw = Drawable & { tile: Tile; elevation?: number };
export type Draw = Drawable & { anchor: Point; order?: number };
export type MarkSink = (tile: Tile, paint: () => void, key?: string, revision?: number, rasterSize?: number) => void;
export type FarmView = "preview" | "ready" | "harvested";
export type TownFlags = { bistro: number; atelier: number; greenhouse: number; pavilion: number };

export const WIDTH = 1040;
export const HEIGHT = 660;
export const TERRAIN_PAD = 240;
export const TERRAIN_HEIGHT = 860;
export const TOOL_ANIMATION_MS = 520;
export const LIGHT_TRANSITION_MS = 1400;
export const RETRO_TILE = 32;

export const OX = WIDTH / 2;
export const OY = 95;

export type AvatarTrack = {
    zone: number;
    fromX: number;
    fromZ: number;
    x: number;
    z: number;
    startedAt: number;
    durationMs?: number;
    appearance: number;
    style: Wardrobe;
    activeCompanion: number;
    running: number;
    lead: boolean;
    toolUse: number;
    toolStartedAt: number;
    direction: Heading;
};

export type SceneState = {
    context: CanvasRenderingContext2D;
    atlasImage?: AvatarSpriteSink;
    atlasPrimitives?: () => void;
    motion: MediaQueryList;
    sprites: ReturnType<typeof import("../creature-view").creatureSprites>;
    avatars: Map<number, AvatarTrack>;
    movePreview?: AvatarTrack;
    zone: number;
    localProjection: boolean;
    story?: StoryState;
    marker?: Tile;
    discovered: number;
    garden: number[];
    decor: number[];
    collectedForage: number;
    town: TownFlags;
    timeMode: ValleyTime;
    previousTime: ValleyTime;
    timeChangedAt: number;
    weatherMode: ValleyWeather;
    paintedAt: number;
    reducedEffects: boolean;
    retroMode: boolean;
    market: number;
    ferry: number;
    view: FarmView;
    hovered: boolean;
    dirty: boolean;
    invalidate: () => void;
    ownSlot?: number;
    canReachCrop: boolean;
};

export function projectWorld(x: number, z: number, height = 0): Point {
    return [OX + (x - z) * SX, OY + (x + z) * SY - height];
}

export function projectTile(state: Pick<SceneState, "zone" | "localProjection">, x: number, z: number, height = 0): Point {
    const [wx, wz] = state.localProjection ? [x, z] : worldTile(state.zone, x, z);
    return projectWorld(wx, wz, height);
}

export function tileCenter(state: Pick<SceneState, "zone" | "localProjection">, tile: Tile, height = 0): Point {
    return projectTile(state, tile[0] + .5, tile[1] + .5, height);
}

export function displayAvatar(state: SceneState, slot: number, track: AvatarTrack) {
    return slot === state.ownSlot ? state.movePreview ?? track : track;
}

export function stepDuration(track: AvatarTrack) {
    return track.durationMs ?? confirmedStepAnimationMs(Boolean(track.running));
}

export function avatarPosition(track: AvatarTrack, now: number, reducedMotion: boolean): Point {
    const progress = reducedMotion ? 1 :
        Math.max(0, Math.min(1, (now - track.startedAt) / stepDuration(track)));
    return [
        track.fromX + (track.x - track.fromX) * progress,
        track.fromZ + (track.z - track.fromZ) * progress,
    ];
}

export function shape(ctx: CanvasRenderingContext2D, points: Point[], color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.moveTo(...points[0]!);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

export function ellipse(
    ctx: CanvasRenderingContext2D, x: number, y: number,
    width: number, height: number, color: string, angle = 0,
) {
    ctx.beginPath();
    ctx.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
}

export function diamond(
    ctx: CanvasRenderingContext2D,
    state: Pick<SceneState, "zone" | "localProjection">,
    x: number, z: number, color: string, inset = 0,
) {
    shape(ctx, [
        projectTile(state, x + inset, z + inset), projectTile(state, x + 1 - inset, z + inset),
        projectTile(state, x + 1 - inset, z + 1 - inset), projectTile(state, x + inset, z + 1 - inset),
    ], color);
}
