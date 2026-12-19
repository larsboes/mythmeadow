import { readWardrobe, lookFields } from "../../../domain/characters";
import { fittedWardrobe } from "../avatar/avatar-cast";
import { districtTile, isDiagonal, stepLength, worldTile } from "../../../domain/valley-map";
import type { PlayerPosition } from "../../../game/farm";
import { confirmedStepAnimationMs, keyboardStepAnimationMs } from "../../movement-timing";
import type { MovePreview, PreviewEnd } from "../../net/movement-preview";
import { movementConfirmed, movementPreviewCancelled, movementPreviewed, sceneMeasure, traceScene } from "../../scene-performance";
import { gaitPhase } from "../avatar/avatar-gait";
import { stepHeading } from "./heading";
import {
    avatarHeading, avatarLift, avatarPosition, avatarStride,
    type AvatarCorner, type AvatarLiftWaypoint, type AvatarTrack,
} from "./avatar-motion";
import { groundHeight, standHeight, type SceneState } from "./projection";

type TrackingState = Pick<SceneState, "avatars" | "ownSlot" | "movePreview" | "invalidate"> & {
    motion: Pick<MediaQueryList, "matches">;
};
type StepDestination = Pick<AvatarTrack, "x" | "z" | "toLift" | "direction" | "running">;
const waypointProgressEpsilon = 1e-9;

/** A preview the room did not confirm: it moved the avatar elsewhere, the window expired, or the seat reset. */
function cancelPreview(preview: NonNullable<TrackingState["movePreview"]>, end: PreviewEnd | "elsewhere", confirmed?: readonly number[]) {
    if (!traceScene) return;
    movementPreviewCancelled();
    sceneMeasure("movement-preview-correction", preview.startedAt,
        { end, predicted: [preview.zone, preview.x, preview.z], confirmed });
}

/**
 * The room confirmed a tile further along the preview's own direction. Held input sends steps
 * ahead of their confirmations, so two can land between client frames. The avatar catches up
 * instead of snapping back, so this is not a misprediction.
 */
export function previewOvertaken(track: { x: number; z: number }, preview: { x: number; z: number }, x: number, z: number) {
    const dx = Math.sign(preview.x - track.x), dz = Math.sign(preview.z - track.z);
    if (dx === 0 && dz === 0) return false;
    const ahead = (x - preview.x) * dx + (z - preview.z) * dz;
    return ahead > 0 && (x - preview.x) * dz === (z - preview.z) * dx;
}

function distanceAlong(fromX: number, fromZ: number, toX: number, toZ: number, x: number, z: number) {
    if (fromX === toX && x === toX && z >= Math.min(fromZ, toZ) && z <= Math.max(fromZ, toZ)) return Math.abs(z - fromZ);
    if (fromZ === toZ && z === toZ && x >= Math.min(fromX, toX) && x <= Math.max(fromX, toX)) return Math.abs(x - fromX);
}

function stepLiftWaypoints(source: AvatarTrack, fromX: number, fromZ: number, fromLift: number,
    target: StepDestination, corner: AvatarCorner | undefined,
) {
    if (!source.liftWaypoints && source.fromLift === fromLift && source.toLift === fromLift && target.toLift === fromLift &&
        (!corner || corner.lift === fromLift)) return;
    const length = Math.abs(target.x - fromX) + Math.abs(target.z - fromZ);
    if (length === 0) return;
    const points: AvatarLiftWaypoint[] = corner ? [corner] : [];
    const add = (x: number, z: number, lift: number) => {
        // Carry tile centers so repeated reversals discard fractional display positions.
        if (!Number.isInteger(x) || !Number.isInteger(z)) return;
        let distance = distanceAlong(fromX, fromZ, corner?.x ?? target.x, corner?.z ?? target.z, x, z);
        if (distance === undefined && corner) {
            const after = distanceAlong(corner.x, corner.z, target.x, target.z, x, z);
            if (after !== undefined) distance = corner.progress * length + after;
        }
        if (distance === undefined) return;
        const progress = distance / length;
        if (progress <= waypointProgressEpsilon || progress >= 1 - waypointProgressEpsilon ||
            points.some((point) => Math.abs(point.progress - progress) < waypointProgressEpsilon)) return;
        points.push({ x, z, lift, progress });
    };
    // Keep known tile heights still ahead on the new route, even when previews rebase again.
    add(source.fromX, source.fromZ, source.fromLift);
    for (const point of source.liftWaypoints ?? []) add(point.x, point.z, point.lift);
    if (source.corner) add(source.corner.x, source.corner.z, source.corner.lift);
    add(source.x, source.z, source.toLift);
    if (target.toLift !== fromLift || points.some((point) => point.lift !== fromLift)) {
        return points.length > 0 ? points.sort((a, b) => a.progress - b.progress) : undefined;
    }
}

/** Start drawing a step toward `target`. A `diagonal` step crosses flat, open ground (`valleyStep`), so it draws a straight line without a corner. */
function beginStep(
    source: AvatarTrack, target: StepDestination, now: number, reducedMotion: boolean, diagonal = false,
) {
    const { x, z, direction, running } = target;
    const [fromX, fromZ] = avatarPosition(source, now, reducedMotion);
    const fromLift = avatarLift(source, now, reducedMotion);
    const currentHeading = avatarHeading(source, now);
    const zFacing = direction === 0 || direction === 2;
    const cornerX = zFacing ? x : fromX;
    const cornerZ = zFacing ? fromZ : z;
    const before = Math.abs(cornerX - fromX) + Math.abs(cornerZ - fromZ);
    const after = Math.abs(x - cornerX) + Math.abs(z - cornerZ);
    const turning = !diagonal && before > 0 && after > 0 && before + after > before;
    const incoming = turning ? stepHeading(fromX, fromZ, cornerX, cornerZ) : direction;
    const stride = reducedMotion ? undefined : avatarStride(source, fromX, fromZ, fromLift, now, false);
    const continuing = stride && currentHeading === incoming;
    const stridePhase = continuing ? stride.phase : stride ? Math.round(stride.phase * 2) / 2 % 1 : .25;
    const strideWeight = continuing ? stride.weight : 0;
    const strideLift = continuing ? fromLift - stride.rise : fromLift;
    const pivot = turning ? districtTile(cornerX, cornerZ) : undefined;
    const corner = turning ? {
        x: cornerX, z: cornerZ, lift: pivot ? groundHeight(pivot.zone, pivot.x, pivot.z) : source.toLift,
        incoming, progress: before / (before + after),
        phase: Math.round(gaitPhase(stridePhase, before, running ? "run" : "walk") * 2) / 2 % 1,
    } : undefined;
    const liftWaypoints = stepLiftWaypoints(source, fromX, fromZ, fromLift, target, corner);
    return { fromX, fromZ, fromLift, startedAt: now, stridePhase, strideWeight, strideLift, corner, liftWaypoints };
}

/** Start or cancel the local visual prediction without moving the confirmed snapshot. */
export function setMovePreview(state: TrackingState, step?: MovePreview, end: PreviewEnd = "reset", now = performance.now()) {
    const track = state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot);
    if (!step) {
        const preview = state.movePreview;
        if (!preview) return;
        state.movePreview = undefined;
        cancelPreview(preview, end);
        if (track) {
            const [x, z] = avatarPosition(preview, now, state.motion.matches);
            const direction = x === track.x && z === track.z ? track.direction : stepHeading(x, z, track.x, track.z);
            const target = { x: track.x, z: track.z, toLift: track.toLift, direction, running: 0 };
            Object.assign(track, beginStep(preview, target, now, state.motion.matches, isDiagonal(preview.x - track.x, preview.z - track.z)),
                { direction, running: 0, durationMs: undefined });
        }
        state.invalidate();
        return;
    }
    const [fromX, fromZ] = worldTile(step.from.zone, step.from.x, step.from.z);
    if (!track || track.zone !== step.from.zone || track.x !== fromX || track.z !== fromZ) return;
    const [x, z] = worldTile(step.to.zone, step.to.x, step.to.z);
    const target = {
        x, z, direction: stepHeading(fromX, fromZ, x, z), running: Number(step.running),
        toLift: standHeight(step.to), deck: step.to.deck,
    };
    const next = beginStep(track, target, now, state.motion.matches, isDiagonal(x - fromX, z - fromZ));
    const remaining = track.running && track.durationMs !== undefined &&
        track.direction === target.direction && !next.corner && !state.motion.matches
        ? track.startedAt + track.durationMs - now : 0;
    state.movePreview = {
        ...track, ...next, ...target, zone: step.to.zone,
        durationMs: step.durationMs ?? keyboardStepAnimationMs(step.running, remaining, stepLength(x - fromX, z - fromZ)),
    };
    movementPreviewed(next.fromX, next.fromZ);
    state.invalidate();
}

/** Reconcile visual avatar tracks with the latest authoritative room snapshot. */
export function syncAvatarTracks(state: TrackingState, players: readonly PlayerPosition[], now = performance.now()) {
    for (const slot of state.avatars.keys()) {
        if (!players.some((player) => player.slot === slot)) {
            state.avatars.delete(slot);
            state.invalidate();
        }
    }
    for (const player of players) {
        const { slot, appearance, activeCompanion, companionShiny, running, toolUse } = player;
        const [x, z] = worldTile(player.zone, player.x, player.z);
        const track = state.avatars.get(slot);
        const preview = slot === state.ownSlot ? state.movePreview : undefined;
        // A player who joined with an unfitted saved mix shows the signature look.
        const style = fittedWardrobe(appearance, readWardrobe(player));
        if (track?.x === x && track.z === z && track.zone === player.zone) {
            const previous = track.style;
            if (track.toolUse !== toolUse) {
                track.toolUse = toolUse;
                track.toolStartedAt = now;
                if (preview) {
                    preview.toolUse = toolUse;
                    preview.toolStartedAt = track.toolStartedAt;
                }
                state.invalidate();
            }
            if (track.appearance !== appearance || track.activeCompanion !== activeCompanion || track.companionShiny !== companionShiny ||
                lookFields.some((field) => previous[field] !== style[field])) {
                track.appearance = appearance;
                track.activeCompanion = activeCompanion;
                track.companionShiny = companionShiny;
                track.style = style;
                if (preview) Object.assign(preview, { appearance, activeCompanion, companionShiny, style });
                state.invalidate();
            }
            continue;
        }
        if (traceScene && track && slot === state.ownSlot) {
            movementConfirmed(track.x, track.z, x, z, track.zone !== player.zone);
        }
        const matchesPreview = preview?.x === x && preview.z === z && preview.zone === player.zone;
        const overtookPreview = preview && track && !matchesPreview && previewOvertaken(track, preview, x, z);
        if (preview) {
            state.movePreview = undefined;
            if (overtookPreview) {
                if (traceScene) sceneMeasure("movement-preview-overtaken", preview.startedAt);
            } else if (!matchesPreview) cancelPreview(preview, "elsewhere", [player.zone, x, z]);
        }
        const adjacent = track && Math.max(Math.abs(track.x - x), Math.abs(track.z - z)) === 1;
        const diagonal = adjacent && isDiagonal(track.x - x, track.z - z);
        const direction = track ? stepHeading(track.x, track.z, x, z) : 0;
        const toLift = standHeight(player);
        const target = { x, z, toLift, direction, running, deck: player.deck };
        const motion = matchesPreview ? preview : track && (adjacent || overtookPreview) ?
            beginStep(preview ?? track, target, now, state.motion.matches, diagonal) : {
                fromX: x, fromZ: z, fromLift: toLift, startedAt: now, stridePhase: .25, strideWeight: 0, strideLift: toLift,
            };
        state.avatars.set(slot, {
            ...motion, ...target, zone: player.zone, appearance, style, activeCompanion, companionShiny, toolUse,
            toolStartedAt: track?.toolUse === toolUse ? track.toolStartedAt : -Infinity,
            durationMs: matchesPreview ? preview.durationMs : diagonal ? confirmedStepAnimationMs(Boolean(running), Math.SQRT2) : undefined,
        });
        state.invalidate();
    }
}
