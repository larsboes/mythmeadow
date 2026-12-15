import { sameTile, valleyStep, worldTile, type ValleyAccess, type ValleyPosition } from "../../domain/valley-map";
import type { MoveRequest } from "../../game/schema";

export type MovePreview = { from: ValleyPosition; to: ValleyPosition; running: boolean; durationMs?: number };
export type PendingMovePreview = MovePreview & { expiresAt: number; request: MoveRequest };

export function predictStep(from: ValleyPosition, dx: number, dz: number, running: boolean, access: ValleyAccess): MovePreview | undefined {
    const to = valleyStep(from, dx, dz, access);
    return to && previewContinuousStep(from, to, dx, dz, running);
}

/** Use a prevalidated step for animation only. Shortcuts and ferries still wait for confirmation. */
export function previewContinuousStep(from: ValleyPosition, to: ValleyPosition, dx: number, dz: number, running: boolean) {
    const [x, z] = worldTile(from.zone, from.x, from.z);
    const [nextX, nextZ] = worldTile(to.zone, to.x, to.z);
    if (nextX - x !== dx || nextZ - z !== dz) return;
    return { from: { zone: from.zone, x: from.x, z: from.z, deck: from.deck }, to, running };
}

/** A pending preview ends on movement, a cooldown refusal, a timeout, or seat/link replacement. */
export type PreviewEnd = "confirmed" | "cooldown" | "expired" | "reset";

/** The reason the preview has ended, or undefined while it is still waiting for the room. */
export function previewResolved(preview: PendingMovePreview, confirmed: ValleyPosition | undefined, now: number): PreviewEnd | undefined {
    if (!confirmed || !preview.request.connectionCurrent()) return "reset";
    if (!sameTile(confirmed, preview.from)) return "confirmed";
    if (preview.request.cooldownRejected()) return "cooldown";
    return now >= preview.expiresAt ? "expired" : undefined;
}
