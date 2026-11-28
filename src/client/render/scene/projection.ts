import type { RasterContext } from "../sprite-pixels";
import type { AvatarSpriteSink } from "../avatar/avatar-sprites";
import type { SpriteAtlas } from "./gpu-atlas";
import type { FloatingPopup } from "./popups";
import type { Wardrobe } from "../../../domain/characters";
import type { FelledTree } from "../../../domain/grove";
import type { Tile } from "../../../domain/map";
import type { StoryState } from "../../../domain/story";
import type { ValleyTime, ValleyWeather } from "../../../domain/valley-events";
import { standingLevel } from "../../../domain/terrain/grid";
import { districts, worldTile } from "../../../domain/valley-map";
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
export type Draw = Drawable & { anchor: Point; order?: number; treeKey?: number };
export type MarkSink = (tile: Tile, paint: () => void, key?: string, revision?: number, rasterSize?: number) => void;
export type FarmView = "preview" | "ready" | "harvested";
export type TownFlags = { bistro: number; atelier: number; greenhouse: number; pavilion: number; cottage?: number };

export const WIDTH = 1040;
export const HEIGHT = 660;
export const TERRAIN_PAD = 240;
export const TERRAIN_HEIGHT = 1000;
export const TOOL_ANIMATION_MS = 520;
export const LIGHT_TRANSITION_MS = 1400;
export const RETRO_TILE = 32;
/** Screen pixels per terrace level. Two levels are a little more than one tile's projected depth. */
export const LEVEL_HEIGHT = 22;

export const OX = WIDTH / 2;
export const OY = 95;

/** Exact canvas padding and dimensions for a district of the given tile size (supports 24x24, 32x32, etc.). */
export function districtCanvasSize(size: number) {
    const pad = Math.max(TERRAIN_PAD, size * SX - OX + 80);
    const width = WIDTH + pad * 2;
    const height = Math.max(TERRAIN_HEIGHT, OY + size * 2 * SY + 180);
    return { pad, width, height };
}

export type AvatarTrack = {
    zone: number;
    fromX: number;
    fromZ: number;
    fromLift: number;
    x: number;
    z: number;
    toLift: number;
    startedAt: number;
    durationMs?: number;
    appearance: number;
    style: Wardrobe;
    activeCompanion: number;
    companionShiny: number;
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
    pickups: number;
    felled: FelledTree[];
    popups: FloatingPopup[];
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
    /**
     * Pixels added to every projected point. Set while painting something anchored to one tile, or
     * while baking one terrace level; undefined means level ground.
     */
    groundLift?: number;
};

export function projectWorld(x: number, z: number, height = 0): Point {
    return [OX + (x - z) * SX, OY + (x + z) * SY - height];
}

/** Projection inputs shared by live scenes and worker bakes. */
export type Projector = Pick<SceneState, "zone" | "localProjection" | "groundLift">;

export function projectTile(state: Projector, x: number, z: number, height = 0): Point {
    const [wx, wz] = state.localProjection ? [x, z] : worldTile(state.zone, x, z);
    return projectWorld(wx, wz, height + (state.groundLift ?? 0));
}

export function tileCenter(state: Projector, tile: Tile, height = 0): Point {
    return projectTile(state, tile[0] + .5, tile[1] + .5, height);
}

/** Standing height in pixels of a district tile; stairs count half a level. */
export function groundHeight(zone: number, x: number, z: number) {
    const tile = districts[zone]?.tile(Math.floor(x), Math.floor(z));
    return standingLevel(tile) * LEVEL_HEIGHT;
}

/** Paint something anchored to one tile at that tile's ground height. */
export function atGround(state: SceneState, zone: number, tile: Tile, paint: () => void) {
    const lift = state.groundLift;
    state.groundLift = groundHeight(zone, tile[0], tile[1]);
    try { paint(); }
    finally { state.groundLift = lift; }
}

export function displayAvatar(state: SceneState, slot: number, track: AvatarTrack) {
    return slot === state.ownSlot ? state.movePreview ?? track : track;
}

function stepDuration(track: AvatarTrack) {
    return track.durationMs ?? confirmedStepAnimationMs(Boolean(track.running));
}

function stepProgress(track: AvatarTrack, now: number, reducedMotion: boolean) {
    return reducedMotion ? 1 : Math.max(0, Math.min(1, (now - track.startedAt) / stepDuration(track)));
}

export function avatarPosition(track: AvatarTrack, now: number, reducedMotion: boolean): Point {
    const progress = stepProgress(track, now, reducedMotion);
    return [
        track.fromX + (track.x - track.fromX) * progress,
        track.fromZ + (track.z - track.fromZ) * progress,
    ];
}

/** Ground height under a walking avatar, eased between the two tiles of the current step. */
export function avatarLift(track: AvatarTrack, now: number, reducedMotion: boolean) {
    const progress = stepProgress(track, now, reducedMotion);
    return track.fromLift + (track.toLift - track.fromLift) * progress;
}

/** Fade perpendicular to a projected edge even when the tile-space axes are skewed. */
export function edgeGradient(ctx: RasterContext, [x, y]: Point, [u, v]: Point, [ox, oy]: Point) {
    const dx = u - x, dy = v - y;
    const along = ((ox - x) * dx + (oy - y) * dy) / (dx * dx + dy * dy);
    return ctx.createLinearGradient(x, y, ox - dx * along, oy - dy * along);
}

export function shape(ctx: RasterContext, points: Point[], color: string | CanvasGradient) {
    ctx.beginPath();
    ctx.moveTo(...points[0]!);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

export function ellipse(
    ctx: RasterContext, x: number, y: number,
    width: number, height: number, color: string, angle = 0,
) {
    ctx.beginPath();
    ctx.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
}

export function diamond(
    ctx: RasterContext,
    state: Projector,
    x: number, z: number, color: string, inset = 0,
) {
    shape(ctx, [
        projectTile(state, x + inset, z + inset), projectTile(state, x + 1 - inset, z + inset),
        projectTile(state, x + 1 - inset, z + 1 - inset), projectTile(state, x + inset, z + 1 - inset),
    ], color);
}
