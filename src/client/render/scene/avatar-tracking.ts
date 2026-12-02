import { readWardrobe, wardrobeFields } from "../../../domain/characters";
import { districtTile, worldTile } from "../../../domain/valley-map";
import type { PlayerPosition } from "../../../game/farm";
import { keyboardStepAnimationMs } from "../../movement-timing";
import type { MovePreview, PreviewEnd } from "../../net/movement-preview";
import { movementConfirmed, movementPreviewCancelled, movementPreviewed, sceneMeasure, traceScene } from "../../scene-performance";
import { gaitPhase } from "../avatar/avatar-gait";
import { stepHeading, type Heading } from "./heading";
import {
    avatarHeading, avatarLift, avatarPosition, avatarStride, groundHeight,
    type AvatarTrack, type SceneState,
} from "./projection";

type TrackingState = Pick<SceneState, "avatars" | "ownSlot" | "movePreview" | "invalidate"> & {
    motion: Pick<MediaQueryList, "matches">;
};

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
    if (Math.abs(dx) + Math.abs(dz) !== 1) return false;
    const ahead = (x - preview.x) * dx + (z - preview.z) * dz;
    return ahead > 0 && (x - preview.x) * dz === (z - preview.z) * dx;
}

function beginStep(
    source: AvatarTrack, x: number, z: number, direction: Heading, running: number, now: number, reducedMotion: boolean,
) {
    const [fromX, fromZ] = avatarPosition(source, now, reducedMotion);
    const fromLift = avatarLift(source, now, reducedMotion);
    const currentHeading = avatarHeading(source, now);
    const zFacing = direction === 0 || direction === 2;
    const cornerX = zFacing ? x : fromX;
    const cornerZ = zFacing ? fromZ : z;
    const before = Math.abs(cornerX - fromX) + Math.abs(cornerZ - fromZ);
    const after = Math.abs(x - cornerX) + Math.abs(z - cornerZ);
    const turning = before > 0 && after > 0 && before + after > before;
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
    return { fromX, fromZ, fromLift, startedAt: now, stridePhase, strideWeight, strideLift, corner };
}

/** Start or cancel the local visual prediction without moving the confirmed snapshot. */
export function setMovePreview(state: TrackingState, step?: MovePreview, end: PreviewEnd = "reset") {
    const track = state.ownSlot === undefined ? undefined : state.avatars.get(state.ownSlot);
    const now = performance.now();
    if (!step) {
        const preview = state.movePreview;
        if (!preview) return;
        state.movePreview = undefined;
        cancelPreview(preview, end);
        if (track) {
            const [x, z] = avatarPosition(preview, now, state.motion.matches);
            const direction = x === track.x && z === track.z ? track.direction : stepHeading(x, z, track.x, track.z);
            Object.assign(track, beginStep(preview, track.x, track.z, direction, 0, now, state.motion.matches),
                { direction, running: 0, durationMs: undefined });
        }
        state.invalidate();
        return;
    }
    const [fromX, fromZ] = worldTile(step.from.zone, step.from.x, step.from.z);
    if (!track || track.zone !== step.from.zone || track.x !== fromX || track.z !== fromZ) return;
    const [x, z] = worldTile(step.to.zone, step.to.x, step.to.z);
    const direction = stepHeading(fromX, fromZ, x, z);
    const running = Number(step.running);
    const next = beginStep(track, x, z, direction, running, now, state.motion.matches);
    state.movePreview = {
        ...track, ...next, zone: step.to.zone, x, z, direction, running,
        toLift: groundHeight(step.to.zone, step.to.x, step.to.z),
        durationMs: step.durationMs ?? keyboardStepAnimationMs(step.running),
    };
    movementPreviewed(next.fromX, next.fromZ);
    state.invalidate();
}

/** Reconcile visual avatar tracks with the latest authoritative room snapshot. */
export function syncAvatarTracks(state: TrackingState, players: readonly PlayerPosition[]) {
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
        const style = readWardrobe(player);
        if (track?.x === x && track.z === z && track.zone === player.zone) {
            const previous = track.style;
            if (track.toolUse !== toolUse) {
                track.toolUse = toolUse;
                track.toolStartedAt = performance.now();
                if (preview) {
                    preview.toolUse = toolUse;
                    preview.toolStartedAt = track.toolStartedAt;
                }
                state.invalidate();
            }
            if (track.appearance !== appearance || track.activeCompanion !== activeCompanion || track.companionShiny !== companionShiny ||
                wardrobeFields.some((field) => previous[field] !== style[field])) {
                track.appearance = appearance;
                track.activeCompanion = activeCompanion;
                track.companionShiny = companionShiny;
                track.style = style;
                if (preview) Object.assign(preview, { appearance, activeCompanion, companionShiny, style });
                state.invalidate();
            }
            continue;
        }
        const now = performance.now();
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
        const adjacent = track && Math.abs(track.x - x) + Math.abs(track.z - z) === 1;
        const direction = track ? stepHeading(track.x, track.z, x, z) : 0;
        const toLift = groundHeight(player.zone, player.x, player.z);
        const motion = matchesPreview ? preview : track && (adjacent || overtookPreview) ?
            beginStep(preview ?? track, x, z, direction, running, now, state.motion.matches) : {
                fromX: x, fromZ: z, fromLift: toLift, startedAt: now, stridePhase: .25, strideWeight: 0, strideLift: toLift,
            };
        state.avatars.set(slot, {
            ...motion, zone: player.zone, x, z, toLift, appearance, style, activeCompanion, companionShiny, direction, running, toolUse,
            toolStartedAt: track?.toolUse === toolUse ? track.toolStartedAt : -Infinity,
            durationMs: matchesPreview ? preview.durationMs : undefined,
        });
        state.invalidate();
    }
}
