import { sameTile, valleyStep, worldTile, type ValleyAccess, type ValleyPosition } from "../../domain/valley-map";

export type MovePreview = { from: ValleyPosition; to: ValleyPosition; running: boolean; durationMs?: number };
export type PendingMovePreview = MovePreview & { expiresAt: number; connectionCurrent: () => boolean };

export function predictStep(from: ValleyPosition, dx: number, dz: number, running: boolean, access: ValleyAccess): MovePreview | undefined {
    const to = valleyStep(from, dx, dz, access);
    return to && previewContinuousStep(from, to, dx, dz, running);
}

/** Use a prevalidated step for animation only. Shortcuts and ferries still wait for confirmation. */
export function previewContinuousStep(from: ValleyPosition, to: ValleyPosition, dx: number, dz: number, running: boolean) {
    const [x, z] = worldTile(from.zone, from.x, from.z);
    const [nextX, nextZ] = worldTile(to.zone, to.x, to.z);
    if (nextX - x !== dx || nextZ - z !== dz) return;
    return { from: { zone: from.zone, x: from.x, z: from.z }, to, running };
}

/** Why a pending preview ended: the room confirmed a move, the window ran out, or the seat or link changed. */
export type PreviewEnd = "confirmed" | "expired" | "reset";

/** The reason the preview has ended, or undefined while it is still waiting for the room. */
export function previewResolved(preview: PendingMovePreview, confirmed: ValleyPosition | undefined, now: number): PreviewEnd | undefined {
    if (!confirmed || !preview.connectionCurrent()) return "reset";
    if (!sameTile(confirmed, preview.from)) return "confirmed";
    return now >= preview.expiresAt ? "expired" : undefined;
}
