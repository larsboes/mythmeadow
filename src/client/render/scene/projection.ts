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
import { spanAt } from "../../../domain/terrain/spans";
import { districts, worldTile } from "../../../domain/valley-map";
import { confirmedStepAnimationMs } from "../../movement-timing";
import { SX, SY, type Heading } from "./heading";
import { gaitPhase, gaitRiseWeight, gaitStepTravel, type Gait } from "../avatar/avatar-gait";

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
export type MarkSink = (tile: Tile, paint: () => void, key?: string, revision?: number, rasterSize?: number,
    atlasPaint?: (atlas: SpriteAtlas) => void) => void;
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

/** A known route position and its elevation at a fraction of the animated step. */
export type AvatarLiftWaypoint = {
    x: number;
    z: number;
    lift: number;
    progress: number;
};

export type AvatarCorner = AvatarLiftWaypoint & {
    incoming: Heading;
    phase: number;
};

export type AvatarTrack = {
    zone: number;
    /** 1 while the avatar stands on a rope-bridge deck; it then draws above the deck tile. */
    deck?: number;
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
    stridePhase: number;
    strideWeight: number;
    /** Elevation at which the current supporting heel touched down. */
    strideLift: number;
    corner?: AvatarCorner;
    liftWaypoints?: readonly AvatarLiftWaypoint[];
    toolUse: number;
    toolStartedAt: number;
    direction: Heading;
};

export type SceneState = {
    context: CanvasRenderingContext2D;
    atlasImage?: AvatarSpriteSink;
    atlasPrimitives?: () => void;
    motion: MediaQueryList;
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
    /** The local player's screen box and draw depth this frame; trees in front of it turn see-through. */
    seeThrough?: { left: number; top: number; right: number; bottom: number; depth: number };
    /**
     * Pixels added to every projected point. Set while painting something anchored to one tile, or
     * while baking one terrace level; undefined means level ground.
     */
    groundLift?: number;
};

/** Track the local camera follows, including an unconfirmed step. */
export function cameraAvatar(state: SceneState) {
    return state.movePreview ?? (state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot));
}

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

/** Standing height in pixels of a walker: a rope-bridge deck's level, or the ground below it. */
export function standHeight(position: { zone: number; x: number; z: number; deck?: number }) {
    const span = position.deck ? spanAt(districts[position.zone]?.spans ?? [], position.x, position.z) : undefined;
    return span ? span.level * LEVEL_HEIGHT : groundHeight(position.zone, position.x, position.z);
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

function lerp(from: number, to: number, progress: number) {
    return from + (to - from) * progress;
}

/** Follow both legs of a turn when a new step begins before the preceding tile is painted. */
export function avatarPosition(track: AvatarTrack, now: number, reducedMotion: boolean): Point {
    const progress = stepProgress(track, now, reducedMotion);
    const corner = track.corner;
    if (!corner) return [lerp(track.fromX, track.x, progress), lerp(track.fromZ, track.z, progress)];
    if (progress < corner.progress) {
        const before = progress / corner.progress;
        return [lerp(track.fromX, corner.x, before), lerp(track.fromZ, corner.z, before)];
    }
    const after = (progress - corner.progress) / (1 - corner.progress);
    return [lerp(corner.x, track.x, after), lerp(corner.z, track.z, after)];
}

function avatarLiftAtProgress(track: AvatarTrack, progress: number) {
    if (!track.liftWaypoints) return lerp(track.fromLift, track.toLift, progress);
    let fromProgress = 0;
    let fromLift = track.fromLift;
    for (const point of track.liftWaypoints) {
        if (progress < point.progress) return lerp(fromLift, point.lift, (progress - fromProgress) / (point.progress - fromProgress));
        fromProgress = point.progress;
        fromLift = point.lift;
    }
    return lerp(fromLift, track.toLift, (progress - fromProgress) / (1 - fromProgress));
}

/** Interpolate the height of the avatar through the known landing and corner heights. */
export function avatarLift(track: AvatarTrack, now: number, reducedMotion: boolean) {
    return avatarLiftAtProgress(track, stepProgress(track, now, reducedMotion));
}

const strideTransitionMs = 48;

const gaitFor = (track: AvatarTrack): Gait => track.running ? "run" : "walk";
const distanceFrom = (x: number, z: number, fromX: number, fromZ: number) => Math.abs(x - fromX) + Math.abs(z - fromZ);
const stepEnd = (track: AvatarTrack) => track.startedAt + stepDuration(track);
const turnAt = (track: AvatarTrack, corner: AvatarCorner) => track.startedAt + stepDuration(track) * corner.progress;

/** Keep painting during the short release to the resting sprite. */
export function avatarStrideActive(track: AvatarTrack, now: number) {
    return (track.fromX !== track.x || track.fromZ !== track.z) && now < stepEnd(track) + strideTransitionMs;
}

/** Face the leg of the route currently being drawn. */
export function avatarHeading(track: AvatarTrack, now: number) {
    const corner = track.corner;
    return corner && now < turnAt(track, corner) ? corner.incoming : track.direction;
}

/** Sample the supporting foot from the distance already drawn in this direction. */
export function avatarStridePhase(track: AvatarTrack, x: number, z: number, now: number) {
    const corner = track.corner;
    return corner && now >= turnAt(track, corner) ?
        gaitPhase(corner.phase, distanceFrom(x, z, corner.x, corner.z), gaitFor(track)) :
        gaitPhase(track.stridePhase, distanceFrom(x, z, track.fromX, track.fromZ), gaitFor(track));
}

/** Fade contact at a start, a turn, and the final planted step. Keep a single silhouette. */
export function avatarStride(track: AvatarTrack, x: number, z: number, lift: number, now: number, prefetch: boolean) {
    if (!avatarStrideActive(track, now)) return;
    const phase = avatarStridePhase(track, x, z, now);
    const ease = (linear: number) => {
        const t = Math.max(0, Math.min(1, linear));
        return t * t * (3 - 2 * t);
    };
    const stop = ease((now - stepEnd(track)) / strideTransitionMs);
    const turn = track.corner ? turnAt(track, track.corner) : -Infinity;
    const turned = now >= turn ? track.corner : undefined;
    const leave = now < turn ? ease((turn - now) / Math.min(strideTransitionMs, turn - track.startedAt)) : 1;
    const time = ease((now - (turned ? turn : track.startedAt)) / strideTransitionMs);
    const weight = lerp(turned ? 0 : track.strideWeight, 1, time);
    const gait = gaitFor(track);
    const fromLift = turned?.lift ?? track.fromLift;
    const contactLift = turned?.lift ?? track.strideLift;
    let rise = 0;
    if (track.liftWaypoints || lift !== fromLift || lift !== contactLift) {
        const distance = distanceFrom(x, z, turned?.x ?? track.fromX, turned?.z ?? track.fromZ);
        const sinceContact = gaitStepTravel(gait, phase);
        if (distance > sinceContact) {
            const length = distanceFrom(track.x, track.z, track.fromX, track.fromZ);
            const contactProgress = Math.max(0, stepProgress(track, now, false) - sinceContact / length);
            rise = lift - avatarLiftAtProgress(track, contactProgress);
        } else rise = lift - contactLift;
    }
    const posePhase = lerp(phase, phase < .5 ? .25 : .75, stop);
    // Settling shifts the pose toward mid-stance. Preserve the released elevation weight.
    if (stop > 0 && rise !== 0) rise *= gaitRiseWeight(phase) / gaitRiseWeight(posePhase);
    return { gait, phase: posePhase, prefetch, weight: weight * leave * (1 - stop), rise };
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
