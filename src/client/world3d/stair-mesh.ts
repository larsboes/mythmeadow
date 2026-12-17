import { Ground } from "../../domain/terrain/ground";
import { linearColor } from "./color";
import { hash01 } from "./detail-kinds";
import { shadeColor, type SurfaceBuilder, type Vec3 } from "./surface-builder";
import { isSink, LEVEL_RISE, SKIRT_BASE, stairClimb, type TileSampler, WATER_BED, WATER_DROP } from "./terrain-mesh";

/** Steps per stair tile. The risers split one terrace level evenly, with the landing's edge as the last one. */
export const STAIR_STEPS = 4;
/** How far a tread's nose hangs over the riser below, and how thick it is. */
const NOSE = 0.035, NOSE_THICKNESS = 0.04;
/** A cheek wall along an open side: its width, and how far it stands above the steps. */
const CHEEK = 0.13, CHEEK_RISE = 0.14;

const rgb = (hex: string): Vec3 => { const [r, g, b] = linearColor(hex); return [r, g, b]; };
const TREAD = rgb("#c2b293"), RISER = rgb("#8f826c"), CHEEK_TOP = rgb("#ad9e83"), CHEEK_SIDE = rgb("#857965");

const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** The top of tread `step` on stairs whose foot is at height `low`. The risers split one level evenly. */
const treadTop = (low: number, step: number) => low + (LEVEL_RISE * (step + 1)) / (STAIR_STEPS + 1);

/**
 * Mesh a stair tile as stone steps with cheek walls on its open sides. The steps climb toward the
 * stair's landing and stand on the lowest floor beside them, so no side shows a gap. Returns false
 * for a stair without a landing, which keeps its plain slope.
 */
export function meshStairs(walls: SurfaceBuilder, sample: TileSampler, wx: number, wz: number) {
    const tile = sample(wx, wz)!, climb = stairClimb(sample, wx, wz);
    if (!climb) return false;
    const { dx, dz } = climb;
    const low = tile.level * LEVEL_RISE;
    let floor = low;
    for (const [sx, sz] of sides) {
        const next = sample(wx + sx, wz + sz);
        floor = Math.min(floor, !next ? SKIRT_BASE : next.level * LEVEL_RISE - (isSink(next.kind) ? WATER_DROP + WATER_BED : 0));
    }
    // u runs up the stairs from the low edge, v across them.
    const at = (u: number, v: number, y: number): Vec3 => [wx + 0.5 + dx * (u - 0.5) - dz * (v - 0.5), y, wz + 0.5 + dz * (u - 0.5) + dx * (v - 0.5)];
    const down: Vec3 = [-dx, 0, -dz], up: Vec3 = [0, 1, 0];
    const across = (v: number): Vec3 => v < 0.5 ? [dz, 0, -dx] : [-dz, 0, dx];
    // A side is open where its neighbor does not rise above the stairs' foot: a cheek wall guards it.
    const open = [-1, 1].map((side) => {
        const next = sample(wx - dz * side, wz + dx * side);
        return !next || (next.level <= tile.level && next.kind !== Ground.Stairs);
    });
    const [v0, v1] = [open[0] ? CHEEK : 0, open[1] ? 1 - CHEEK : 1];
    for (let i = 0; i < STAIR_STEPS; i++) {
        const u0 = i / STAIR_STEPS, u1 = (i + 1) / STAIR_STEPS, y = treadTop(low, i);
        const shade = 0.9 + hash01(wx, wz, i, 81) * 0.12;
        const nose = i === 0 ? 0 : NOSE;
        walls.quad([at(u0 - nose, v0, y), at(u1, v0, y), at(u1, v1, y), at(u0 - nose, v1, y)], up, shadeColor(TREAD, shade));
        walls.quad([at(u0, v0, floor), at(u0, v1, floor), at(u0, v1, y - NOSE_THICKNESS), at(u0, v0, y - NOSE_THICKNESS)], down, shadeColor(RISER, shade));
        walls.quad([at(u0 - nose, v0, y - NOSE_THICKNESS), at(u0 - nose, v1, y - NOSE_THICKNESS), at(u0 - nose, v1, y), at(u0 - nose, v0, y)], down, shadeColor(TREAD, shade * 0.85));
        if (nose) walls.quad([at(u0 - nose, v0, y - NOSE_THICKNESS), at(u0, v0, y - NOSE_THICKNESS), at(u0, v1, y - NOSE_THICKNESS), at(u0 - nose, v1, y - NOSE_THICKNESS)], [0, -1, 0], shadeColor(RISER, 0.6));
        for (const [side, v] of [v0, v1].entries()) {
            if (!open[side]) walls.quad([at(u0, v, floor), at(u1, v, floor), at(u1, v, y), at(u0, v, y)], across(v), shadeColor(RISER, shade * 0.8));
        }
    }
    if (open[0]) cheek(walls, at, [0, CHEEK], low, floor, across(0));
    if (open[1]) cheek(walls, at, [1, 1 - CHEEK], low, floor, across(1));
    return true;
}

/** A cheek wall from the stairs' foot up to the landing, between `outer` and `inner` across the stairs. */
function cheek(walls: SurfaceBuilder, at: (u: number, v: number, y: number) => Vec3, [outer, inner]: readonly [number, number], low: number, floor: number, outside: Vec3) {
    const foot = low + CHEEK_RISE, head = low + LEVEL_RISE + CHEEK_RISE * 0.4;
    const inside: Vec3 = [-outside[0], 0, -outside[2]];
    const [a, b] = [at(0, 0, 0), at(1, 0, 0)];
    walls.quad([at(0, outer, foot), at(1, outer, head), at(1, inner, head), at(0, inner, foot)], [0, 1, 0], CHEEK_TOP);
    walls.quad([at(0, outer, floor), at(1, outer, floor), at(1, outer, head), at(0, outer, foot)], outside, CHEEK_SIDE);
    walls.quad([at(0, inner, floor), at(1, inner, floor), at(1, inner, head), at(0, inner, foot)], inside, shadeColor(CHEEK_SIDE, 0.85));
    walls.quad([at(0, outer, floor), at(0, inner, floor), at(0, inner, foot), at(0, outer, foot)], [a[0] - b[0], 0, a[2] - b[2]], CHEEK_SIDE);
}

/**
 * The top of the tread under world point (x, z) on a stair with a landing, or undefined anywhere else.
 * It matches the treads that `meshStairs` draws, without the noses.
 */
export function treadHeight(sample: TileSampler, x: number, z: number) {
    const tx = Math.floor(x), tz = Math.floor(z);
    const climb = stairClimb(sample, tx, tz);
    if (!climb) return undefined;
    // How far up the stairs the point is, from 0 at the low edge to 1 at the landing.
    const up = 0.5 + (x - tx - 0.5) * climb.dx + (z - tz - 0.5) * climb.dz;
    const step = Math.min(STAIR_STEPS - 1, Math.max(0, Math.floor(up * STAIR_STEPS)));
    return treadTop(sample(tx, tz)!.level * LEVEL_RISE, step);
}
