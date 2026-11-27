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

export function previewResolved(preview: PendingMovePreview, confirmed: ValleyPosition | undefined, now: number) {
    return !confirmed || !sameTile(confirmed, preview.from) || now >= preview.expiresAt || !preview.connectionCurrent();
}
