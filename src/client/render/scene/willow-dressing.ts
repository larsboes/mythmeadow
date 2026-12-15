import { ellipse, type Point } from "./projection";

/** House-local painting helpers. `a` runs along the front, `b` toward the front plane `v`, `h` is height in pixels. */
export type HouseFrame = {
    ctx: CanvasRenderingContext2D;
    at: (a: number, b: number, h?: number) => Point;
    face: (a: number, b: number, low: number, high: number, color: string, plane?: number) => void;
    side: (a: number, b: number, low: number, high: number, color: string) => void;
    u: number;
    v: number;
    random: () => number;
};

/** Blossom palettes shared by the village and the farm. */
export const blooms = {
    rose: ["#d9607a", "#f2a0b4", "#fbe1a6"],
    lavender: ["#9a7ccd", "#c9b2ec", "#f4f0ff"],
    marigold: ["#e89a3c", "#f6cf5b", "#d9603f"],
    meadow: ["#f2f0e2", "#f6cf5b", "#8fb4e3"],
} as const;

/** Optional dressing for a finished house. A plot under construction has none. */
export type Dressing = {
    /** Blossom colors for window boxes and door pots, picked in turn. */
    blooms: readonly string[];
    box: string;
    shutter: string;
};

const leaf = ["#4f7a45", "#66904f", "#3f6a3d"] as const;
const stone = ["#8f8573", "#a29680", "#7f7766"] as const;

/** Leaves, then blossoms, along a planter top from `from` to `to`. Shared by every house that has planters. */
export function blossomRow(ctx: CanvasRenderingContext2D, random: () => number, blooms: readonly string[],
    from: Point, to: Point, count: number) {
    for (let i = 0; i <= count; i++) {
        const t = i / count;
        const x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t;
        ellipse(ctx, x, y - 1, 2.6, 2, leaf[i % leaf.length]!);
    }
    for (let i = 0; i < count; i++) {
        const t = (i + .5 + (random() - .5) * .5) / count;
        const x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t - 2.5 - random() * 1.5;
        ellipse(ctx, x, y, 1.7, 1.5, blooms[(i + Math.floor(random() * 3)) % blooms.length]!);
        ellipse(ctx, x - .4, y - .4, .6, .55, "#fff6dc");
    }
}

/** Coursed stones along the plinth on both visible walls. */
export function paintPlinth(frame: HouseFrame) {
    const { face, side, u, v, random } = frame;
    for (const [course, low] of [[0, 0], [1, 4]] as const) {
        for (let a = -u + course * .09; a < u; a += .18) {
            face(a, Math.min(u, a + .16), low + .5, low + 3.6, stone[Math.floor(random() * stone.length)]!, v + .006);
        }
        for (let b = -v + course * .09; b < v; b += .18) {
            side(b, Math.min(v, b + .16), low + .5, low + 3.6, stone[Math.floor(random() * stone.length)]!);
        }
    }
}

/** Shutters and a planted box at the front window, boxes under the side windows, and pots by the door. */
export function dressHouse(frame: HouseFrame, dressing: Dressing, window: number, door: number) {
    const { at, face, side, u, v } = frame;
    const { blooms, box, shutter } = dressing;
    face(window - .31, window - .225, 15, 36, shutter, v + .016);
    face(window + .225, window + .31, 15, 36, shutter, v + .016);
    face(window - .26, window + .26, 10, 14, box, v + .05);
    blossomRow(frame.ctx, frame.random, blooms, at(window - .24, v + .05, 15), at(window + .24, v + .05, 15), 6);
    for (const s of [-.46, .30]) {
        side(s - .14, s + .14, 13, 17, box);
        blossomRow(frame.ctx, frame.random, blooms, at(u + .02, s - .12, 18), at(u + .02, s + .12, 18), 4);
    }
    for (const offset of [-.36, .36]) {
        const [x, y] = at(door + offset, v + .14, 0);
        ellipse(frame.ctx, x, y + 1, 4.2, 1.8, "#33463466");
        face(door + offset - .07, door + offset + .07, 0, 6, "#a35f3e", v + .14);
        blossomRow(frame.ctx, frame.random, blooms, at(door + offset - .07, v + .14, 7), at(door + offset + .07, v + .14, 7), 2);
    }
}
