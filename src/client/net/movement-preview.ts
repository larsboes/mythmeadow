import { sameTile, valleyStep, type ValleyAccess, type ValleyPosition } from "../../domain/valley-map";

export type MovePreview = { from: ValleyPosition; to: ValleyPosition; running: boolean };
export type PendingMovePreview = MovePreview & { expiresAt: number; connectionCurrent: () => boolean };

export function predictStep(from: ValleyPosition, dx: number, dz: number, running: boolean, access: ValleyAccess): MovePreview | undefined {
    const to = valleyStep(from, dx, dz, access);
    if (to?.zone === from.zone) return { from: { zone: from.zone, x: from.x, z: from.z }, to, running };
}

export function previewResolved(preview: PendingMovePreview, confirmed: ValleyPosition | undefined, now: number) {
    return !confirmed || !sameTile(confirmed, preview.from) || now >= preview.expiresAt || !preview.connectionCurrent();
}
