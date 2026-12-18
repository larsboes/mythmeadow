/** One mark per completed district canvas that used worker bitmaps. */
export const terrainWorkerReadyMark = "mythmeadow:terrain-worker-ready";
/** The last tier actually painted for the active district in an opt-in scene shot. */
export const terrainPaintedMark = "mythmeadow:terrain-painted";

const flags = new URLSearchParams(globalThis.location?.search);
export const traceScene = flags.get("perf") === "1";

/** Cumulative main-thread work outside the renderer. The shot tool subtracts phase boundaries. */
export const sessionProfile = flags.has("profile3d") ? {
    updates: 0, updateMs: 0, pumps: 0, pumpMs: 0,
} : undefined;

/**
 * Cumulative 3D scene work the sync skipped: entity and label writes whose value had not changed, and
 * crown groups too far from the player to sway or hide it. Proves in a shot that the skip paths ran.
 */
export const world3dProfile = flags.has("profile3d") ? {
    steps: 0, skippedWrites: 0, skippedCrownGroups: 0,
} : undefined;

type MovementSample = { keyAt?: number; sentAt: number; dx: number; dz: number; painted?: boolean };
let input: MovementSample | undefined;
let awaitingPaint: { sample: MovementSample; confirmedAt?: number; fromX: number; fromZ: number } | undefined;
const counts = new Map<string, number>();

export function sceneMeasure(name: string, start: number, detail?: object) {
    const key = `mythmeadow:${name}`;
    const count = counts.get(key) ?? 0;
    // Keep diagnostic sessions bounded even if a tab is left running.
    if (count === 512) performance.clearMeasures(key);
    counts.set(key, count === 512 ? 1 : count + 1);
    performance.measure(key, { start, end: performance.now(), detail });
}

export function movementSent(dx: number, dz: number, keyAt?: number) {
    if (!traceScene) return;
    input = { keyAt, sentAt: performance.now(), dx, dz };
    if (keyAt !== undefined) sceneMeasure("key-to-send", keyAt, { dx, dz });
}

export function movementConfirmed(fromX: number, fromZ: number, x: number, z: number, crossed: boolean) {
    if (!input) return;
    const now = performance.now();
    if (now - input.sentAt > 1500) {
        input = undefined;
        return;
    }
    if (!crossed && (x - fromX !== input.dx || z - fromZ !== input.dz)) return;
    sceneMeasure("send-to-confirm", input.sentAt);
    if (!input.painted && awaitingPaint?.sample !== input) {
        awaitingPaint = { sample: input, confirmedAt: now, fromX, fromZ };
    }
    input = undefined;
}

export function movementPreviewed(fromX: number, fromZ: number) {
    if (input && !input.painted) awaitingPaint = { sample: input, fromX, fromZ };
}

export function movementPreviewCancelled() {
    if (awaitingPaint?.confirmedAt === undefined) awaitingPaint = undefined;
}

export function movementPainted(x: number, z: number) {
    if (!awaitingPaint) return;
    const { sample, confirmedAt, fromX, fromZ } = awaitingPaint;
    if (x === fromX && z === fromZ) return;
    awaitingPaint = undefined;
    if (performance.now() - sample.sentAt > 1500) return;
    sample.painted = true;
    if (confirmedAt !== undefined) sceneMeasure("confirm-to-paint", confirmedAt);
    const details = { predicted: confirmedAt === undefined };
    sceneMeasure("send-to-movement", sample.sentAt, details);
    if (sample.keyAt !== undefined) sceneMeasure("key-to-movement", sample.keyAt, details);
}
