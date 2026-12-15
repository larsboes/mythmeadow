import type { Wardrobe } from "../../../domain/characters";
import { confirmedStepAnimationMs } from "../../movement-timing";
import { gaitPhase, gaitRiseWeight, gaitStepTravel, type Gait } from "../avatar/avatar-gait";
import type { Heading } from "./heading";
import type { Point } from "./projection";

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
