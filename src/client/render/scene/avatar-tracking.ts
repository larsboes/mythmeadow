import { readWardrobe, wardrobeFields } from "../../../domain/characters";
import { worldTile } from "../../../domain/valley-map";
import type { PlayerPosition } from "../../../game/farm";
import { keyboardStepAnimationMs } from "../../movement-timing";
import type { MovePreview, PreviewEnd } from "../../net/movement-preview";
import { movementConfirmed, movementPreviewCancelled, movementPreviewed, sceneMeasure, traceScene } from "../../scene-performance";
import { stepHeading } from "./heading";
import { avatarLift, avatarPosition, groundHeight, type SceneState } from "./projection";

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
            [track.fromX, track.fromZ] = avatarPosition(preview, now, state.motion.matches);
            track.fromLift = avatarLift(preview, now, state.motion.matches);
            track.startedAt = now;
            track.durationMs = undefined;
        }
        state.invalidate();
        return;
    }
    const [fromX, fromZ] = worldTile(step.from.zone, step.from.x, step.from.z);
    if (!track || track.zone !== step.from.zone || track.x !== fromX || track.z !== fromZ) return;
    const [x, z] = worldTile(step.to.zone, step.to.x, step.to.z);
    const [visualX, visualZ] = avatarPosition(track, now, state.motion.matches);
    state.movePreview = {
        ...track, zone: step.to.zone, x, z, fromX: visualX, fromZ: visualZ, startedAt: now,
        // A reversal can start partway up a tread. Keep the last visual height, not the floor of the fractional tile.
        fromLift: avatarLift(track, now, state.motion.matches), toLift: groundHeight(step.to.zone, step.to.x, step.to.z),
        durationMs: step.durationMs ?? keyboardStepAnimationMs(step.running), running: Number(step.running),
        lead: !track.lead, direction: stepHeading(fromX, fromZ, x, z),
    };
    movementPreviewed(visualX, visualZ);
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
        if (preview) {
            state.movePreview = undefined;
            if (!matchesPreview && track && previewOvertaken(track, preview, x, z)) {
                if (traceScene) sceneMeasure("movement-preview-overtaken", preview.startedAt);
            } else if (!matchesPreview) cancelPreview(preview, "elsewhere", [player.zone, x, z]);
        }
        const adjacent = track && Math.abs(track.x - x) + Math.abs(track.z - z) === 1;
        const [fromX, fromZ] = matchesPreview ? [preview.fromX, preview.fromZ] :
            adjacent ? avatarPosition(preview ?? track, now, state.motion.matches) : [x, z];
        const direction = track ? stepHeading(track.x, track.z, x, z) : 0;
        const toLift = groundHeight(player.zone, player.x, player.z);
        const fromLift = matchesPreview ? preview.fromLift : adjacent ? avatarLift(preview ?? track, now, state.motion.matches) : toLift;
        state.avatars.set(slot, {
            zone: player.zone, fromX, fromZ, fromLift, x, z, toLift, appearance, style, activeCompanion, companionShiny, direction, running, toolUse, lead: !track?.lead,
            toolStartedAt: track?.toolUse === toolUse ? track.toolStartedAt : -Infinity,
            startedAt: matchesPreview ? preview.startedAt : now,
            durationMs: matchesPreview ? preview.durationMs : undefined,
        });
        state.invalidate();
    }
}
