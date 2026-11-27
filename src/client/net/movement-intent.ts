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
const tapBufferMs = manualStepInterval(false) + 35;

type Hold = { key: Direction; source: string };
type Tap = Hold & { running: boolean; pressedAt: number };
type Step = { dx: number; dz: number; running: boolean; pressedAt?: number };

export function isMovementKey(key: string): key is Direction {
    return Object.hasOwn(directions, key);
}

/** Remember the latest fresh tap through cooldown and give new directions priority over older holds. */
export function createMovementIntent() {
    const held: Hold[] = [];
    let tap: Tap | undefined;

    function release(source: string, canceled = false) {
        const index = held.findIndex((hold) => hold.source === source);
        if (index >= 0) held.splice(index, 1);
        if (canceled && tap?.source === source) tap = undefined;
    }

    return {
        press(key: Direction, running: boolean, pressedAt: number, source = String(key)) {
            release(source);
            held.push({ key, source });
            tap = { key, source, running, pressedAt };
        },
        release,
        step(now: number, running: boolean): Step | undefined {
            if (tap && now - tap.pressedAt >= tapBufferMs) tap = undefined;
            const hold = tap ?? held.at(-1);
            if (!hold) return;
            const [dx, dz] = directions[hold.key];
            if (!tap) return { dx, dz, running };
            return { dx, dz, running: held.some(({ source }) => source === hold.source) ? running : tap.running, pressedAt: tap.pressedAt };
        },
        discardTap() { tap = undefined; },
        clear() { tap = undefined; held.length = 0; },
    };
}
