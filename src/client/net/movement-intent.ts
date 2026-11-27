import type { Tile } from "../../domain/map";
import { manualStepInterval } from "../movement-timing";

const directions = {
    w: [0, -1], arrowup: [0, -1],
    a: [-1, 0], arrowleft: [-1, 0],
    s: [0, 1], arrowdown: [0, 1],
    d: [1, 0], arrowright: [1, 0],
} satisfies Record<string, Tile>;
type Direction = keyof typeof directions;

// One walking cooldown plus room for an animation frame, not a queue of future steps.
const tapBufferMs = manualStepInterval(false) + 35;

type Tap = { key: Direction; running: boolean; pressedAt: number };
type Step = { dx: number; dz: number; running: boolean; pressedAt?: number };

export function isMovementKey(key: string): key is Direction {
    return Object.hasOwn(directions, key);
}

/** Remember the latest fresh tap through cooldown and give new directions priority over older holds. */
export function createMovementIntent() {
    const held: Direction[] = [];
    let tap: Tap | undefined;

    function release(key: Direction) {
        const index = held.indexOf(key);
        if (index >= 0) held.splice(index, 1);
    }

    return {
        press(key: Direction, running: boolean, pressedAt: number) {
            release(key);
            held.push(key);
            tap = { key, running, pressedAt };
        },
        release,
        step(now: number, running: boolean): Step | undefined {
            if (tap && now - tap.pressedAt >= tapBufferMs) tap = undefined;
            const key = tap?.key ?? held.at(-1);
            if (!key) return;
            const [dx, dz] = directions[key];
            if (!tap) return { dx, dz, running };
            return { dx, dz, running: held.includes(key) ? running : tap.running, pressedAt: tap.pressedAt };
        },
        discardTap() { tap = undefined; },
        clear() { tap = undefined; held.length = 0; },
    };
}
