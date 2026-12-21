import type { Tile } from "../../domain/map";
import { manualStepInterval } from "../movement-timing";

const directions = {
    w: [0, -1], arrowup: [0, -1],
    a: [-1, 0], arrowleft: [-1, 0],
    s: [0, 1], arrowdown: [0, 1],
    d: [1, 0], arrowright: [1, 0],
} satisfies Record<string, Tile>;
type Direction = keyof typeof directions;
export type CardinalKey = Extract<Direction, `arrow${string}`>;

// One walking cooldown plus room for an animation frame, not a queue of future steps.
export const tapBufferMs = manualStepInterval(false) + 35;

/**
 * True when a released tap of `ageMs` is stale, given that the frame that just ended took `frameMs` on the
 * wall clock. A slow or stalled frame keeps the tap through two such frames, so a quick reversal survives it.
 * Frames under `tapBufferMs / 2` (about 11 fps) keep the fixed buffer.
 */
export const tapExpired = (ageMs: number, frameMs: number) => ageMs >= tapBufferMs && ageMs > 2 * frameMs;

type Hold = { key: Direction; source: string };
type Tap = Hold & { running: boolean; pressedAt: number; retriedAt?: number };
/** Restore a submitted press if it is still the latest input and has not been retried. */
export type RetryTap = (now: number) => boolean;
/**
 * The step the player asks for. A diagonal also names its two straight parts in `slide`, the newest key
 * first, so the sender can slide along a wall when the diagonal is blocked.
 */
export type Step = { dx: number; dz: number; running: boolean; pressedAt?: number; slide?: readonly [Tile, Tile] };

/** True when two directions run along different axes, so they combine into a diagonal. */
const crosses = (a: Tile, b: Tile) => (a[0] === 0) !== (b[0] === 0);

export function isMovementKey(key: string): key is Direction {
    return Object.hasOwn(directions, key);
}

/** Remember the latest fresh tap through cooldown and give new directions priority over older holds. */
export function createMovementIntent() {
    const held: Hold[] = [];
    let tap: Tap | undefined;
    let latestPress: Tap | undefined;
    let frameMs = 0;

    function release(source: string, canceled = false) {
        const index = held.findIndex((hold) => hold.source === source);
        if (index >= 0) held.splice(index, 1);
        if (canceled && latestPress?.source === source) tap = latestPress = undefined;
    }

    return {
        press(key: Direction, running: boolean, pressedAt: number, source = String(key)) {
            release(source);
            tap = latestPress = { key, source, running, pressedAt };
            held.push(tap);
        },
        release,
        step(now: number, running: boolean): Step | undefined {
            const active = held.at(-1);
            // Only released taps expire. A held key still sends its first step after a stalled frame;
            // keep the original timestamp until that step consumes the press.
            if (tap && tap !== active && tapExpired(now - (tap.retriedAt ?? tap.pressedAt), frameMs)) tap = undefined;
            const hold = tap ?? active;
            if (!hold) return;
            const main = directions[hold.key];
            // The newest held key on the other axis turns the step into a diagonal.
            const other = held.findLast((candidate) => crosses(main, directions[candidate.key]));
            const side = other && directions[other.key];
            const [dx, dz] = side ? [main[0] + side[0], main[1] + side[1]] : main;
            const slide = side && { slide: [main, side] as const };
            if (!tap) return { dx, dz, running, ...slide };
            return {
                dx, dz, running: tap === active ? running : tap.running,
                pressedAt: tap.retriedAt === undefined ? tap.pressedAt : undefined, ...slide,
            };
        },
        // A confirmed refusal can restore this press once, never a superseded or canceled press.
        consumeTap(running: boolean): RetryTap | undefined {
            const consumed = tap;
            tap = undefined;
            if (!consumed || consumed.retriedAt !== undefined) return;
            return (now) => {
                if (latestPress !== consumed || consumed.retriedAt !== undefined || tap) return false;
                consumed.retriedAt = now;
                consumed.running = running;
                tap = consumed;
                return true;
            };
        },
        /**
         * Record how long the frame that just ended took on the wall clock. Call it once per frame, before that
         * frame's `step`. rAF timestamps hide a main-thread stall, so measure with `performance.now()`.
         */
        frame(durationMs: number) { frameMs = durationMs; },
        discardTap() { tap = latestPress = undefined; },
        clear() { tap = latestPress = undefined; held.length = 0; },
    };
}
