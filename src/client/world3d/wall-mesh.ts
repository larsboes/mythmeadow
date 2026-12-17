import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { biomeOf, cliffStrata } from "./biomes";
import { linearColor } from "./color";
import { groundTones } from "./ground-tones";
import { meshStairs } from "./stair-mesh";
import { type ColoredMesh, mixColor, shadeColor, SurfaceBuilder, type Vec3 } from "./surface-builder";
import { isSink, LEVEL_RISE, type Owns, SKIRT_BASE, tileCorners, type TileSampler, WATER_BED } from "./terrain-mesh";

// Each side: the neighbor offset, the two corner indices on this tile (in order), and the matching
// corner indices on the neighbor, plus the edge's world positions relative to the tile.
const sides = [
    { dx: 0, dz: -1, mine: [0, 1], theirs: [3, 2], edge: [[0, 0], [1, 0]], outward: [0, 0, -1] },
    { dx: 1, dz: 0, mine: [1, 2], theirs: [0, 3], edge: [[1, 0], [1, 1]], outward: [1, 0, 0] },
    { dx: 0, dz: 1, mine: [2, 3], theirs: [1, 0], edge: [[1, 1], [0, 1]], outward: [0, 0, 1] },
    { dx: -1, dz: 0, mine: [3, 0], theirs: [2, 1], edge: [[0, 1], [0, 0]], outward: [-1, 0, 0] },
] as const;

/** A wall at least this tall is a rock face. A lower one, such as a stream bank, stays a plain wall. */
const ROCK_MIN = 0.5;
/** Height of one stratum of rock, and the stops along a tile edge where a face bends. */
export const ROCK_ROW = 0.3;
export const ROCK_STOPS = [0, 0.25, 0.5, 0.75, 1] as const;
/** How far each stratum leans back from its foot to its top, so a ledge shows above it. */
const STRATA_SLANT = 0.05;
/** The grass lip over a cliff: how far it hangs out and how far it reaches down the face. */
const LIP_OUT = 0.05, LIP_DROP = 0.13;
const rgb = (hex: string): Vec3 => { const [r, g, b] = linearColor(hex); return [r, g, b]; };
/** Rock behind a waterfall, dark and wet, and the moss on a ledge. */
const WET_ROCK = rgb("#5c6660"), MOSS = rgb("#8ea35a");
const strataCache = new Map<number, readonly Vec3[]>();

/** The three strata tones of a district's cliffs. */
function strataOf(zone: number | undefined): readonly Vec3[] {
    const key = zone ?? -1;
    let tones = strataCache.get(key);
    if (!tones) strataCache.set(key, tones = (biomeOf(zone).cliff ?? cliffStrata).map(rgb));
    return tones;
}

/** A repeatable value in 0–1 for a point in the world, so two walls that share an edge agree on it. */
function grain(x: number, y: number, z: number, salt: number) {
    const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt * 19.3) * 43758.5453;
    return value - Math.floor(value);
}

/** The strata tone at world height `y`: bands one `ROCK_ROW` tall, the same on every face of a district. */
function stratum(tones: readonly Vec3[], y: number) {
    return tones[Math.floor(grain(0, Math.floor(y / ROCK_ROW + 0.5), 0, 5) * tones.length)]!;
}

/** The color of the lip over a cliff whose top is `kind`, or undefined where bare rock or water ends it. */
function lipColor(kind: GroundKind, zone: number | undefined): Vec3 | undefined {
    if (isSink(kind) || kind === Ground.Rock || kind === Ground.Stairs) return undefined;
    const [r, g, b] = groundTones(kind, zone)[0];
    return [r * 0.85, g * 0.85, b * 0.85];
}

/**
 * Mesh the cliff walls of the tiles in `[x0, x1) × [z0, z1)`: a wall wherever a tile stands above its
 * neighbor, or above the district skirt. A wall above water reaches down to the water bed. Stairs
 * draw as steps, and a wall that meets stairs reaches down to the stairs' floor behind them.
 */
export function meshWalls(sample: TileSampler, x0: number, z0: number, x1: number, z1: number, owns?: Owns): ColoredMesh | undefined {
    const walls = new SurfaceBuilder();
    for (let wz = z0; wz < z1; wz++) {
        for (let wx = x0; wx < x1; wx++) {
            const here = owns && !owns(wx, wz) ? undefined : sample(wx, wz);
            if (!here) continue;
            if (here.kind === Ground.Stairs && meshStairs(walls, sample, wx, wz)) continue;
            const top = tileCorners(sample, wx, wz)!;
            for (const side of sides) {
                const neighbor = sample(wx + side.dx, wz + side.dz);
                // Level ground meets without a wall. A stair without a landing still shows its slope's side.
                if (neighbor && neighbor.level === here.level && here.kind !== Ground.Stairs) continue;
                const stairs = neighbor?.kind === Ground.Stairs;
                const theirs = tileCorners(sample, wx + side.dx, wz + side.dz);
                const bed = neighbor && isSink(neighbor.kind) ? WATER_BED : 0;
                const bottom = side.theirs.map((i) => !theirs ? SKIRT_BASE : stairs ? neighbor.level * LEVEL_RISE : theirs[i]! - bed);
                const upper = side.mine.map((i) => top[i]!);
                if (upper[0]! <= bottom[0]! && upper[1]! <= bottom[1]!) continue;
                const [[ax, az], [bx, bz]] = side.edge;
                const from: Vec3 = [wx + ax, Math.min(upper[0]!, bottom[0]!), wz + az], to: Vec3 = [wx + bx, Math.min(upper[1]!, bottom[1]!), wz + bz];
                const tones = strataOf(here.zone);
                const fall = isSink(here.kind) && neighbor !== undefined && isSink(neighbor.kind);
                const level = upper[0] === upper[1] && here.kind !== Ground.Stairs;
                if (level && !stairs && !fall && upper[0]! - Math.max(from[1], to[1]) >= ROCK_MIN) {
                    const ends = [-1, 1].map((step) => continues(sample, wx, wz, side, step)) as [boolean, boolean];
                    rockFace(walls, from, to, upper[0]!, side.outward, { tones, lip: lipColor(here.kind, here.zone), ends });
                    continue;
                }
                const color = fall ? WET_ROCK : stratum(tones, upper[0]!);
                walls.quad([from, to, [to[0], upper[1]!, to[2]], [from[0], upper[0]!, from[2]]], side.outward,
                    [shadeColor(color, 0.75), shadeColor(color, 0.75), color, color], true);
            }
        }
    }
    return walls.empty ? undefined : walls.build();
}

/**
 * True when the wall on `side` of a tile runs straight on past its `step` end (-1 at the edge's
 * start, 1 at its end) with the same top and foot. Only then may the face bulge at that end: the next
 * face computes the same point, so the two meet without a crack.
 */
function continues(sample: TileSampler, wx: number, wz: number, side: typeof sides[number], step: number) {
    // Walking along the edge from its start to its end turns the outward normal a quarter to the left.
    const [ax, az] = [-side.outward[2], side.outward[0]];
    const [nx, nz] = [wx + ax * step, wz + az * step];
    const here = sample(wx, wz), below = sample(wx + side.dx, wz + side.dz);
    const next = sample(nx, nz), nextBelow = sample(nx + side.dx, nz + side.dz);
    if (!here || !next || next.level !== here.level || isSink(next.kind) !== isSink(here.kind)) return false;
    if ((lipColor(next.kind, next.zone) === undefined) !== (lipColor(here.kind, here.zone) === undefined)) return false;
    if (!below || !nextBelow) return !below && !nextBelow;
    return nextBelow.level === below.level && isSink(nextBelow.kind) === isSink(below.kind) && nextBelow.kind !== Ground.Stairs && below.kind !== Ground.Stairs;
}

type FaceStyle = { readonly tones: readonly Vec3[]; readonly lip: Vec3 | undefined; readonly ends: readonly [boolean, boolean] };

/**
 * A cliff as stacked strata of faceted rock between two foot points and a level top. Each stratum
 * leans back, so a ledge shows on top of the one below; the bands take the district's rock tones and
 * darken toward the foot. A grass lip hangs over the top. The top and both ends stay on the tile edge,
 * unless the next face continues the wall in line, so faces meet the ground and each other without a gap.
 */
function rockFace(walls: SurfaceBuilder, from: Vec3, to: Vec3, top: number, outward: Vec3, style: FaceStyle) {
    const rockTop = style.lip ? top - LIP_DROP : top;
    const rows = Math.max(2, Math.round((rockTop - Math.min(from[1], to[1])) / ROCK_ROW));
    const last = ROCK_STOPS.length - 1;
    const along = (stop: number) => {
        const inner = stop > 0 && stop < last;
        return ROCK_STOPS[stop]! + (inner ? (grain(from[0] + stop, 0, from[2], 1) - 0.5) * 0.12 : 0);
    };
    const free = (stop: number) => stop === 0 ? style.ends[0] : stop === last ? style.ends[1] : true;
    const place = (stop: number, y: number, out: number): Vec3 => {
        const t = along(stop);
        return [from[0] + (to[0] - from[0]) * t + outward[0] * out, y, from[2] + (to[2] - from[2]) * t + outward[2] * out];
    };
    const height = (stop: number, row: number) => {
        const t = along(stop), foot = from[1] + (to[1] - from[1]) * t;
        const lift = row > 0 && row < rows ? (grain(...place(stop, 0, 0), 2 + row) - 0.5) * 0.08 : 0;
        return foot + (rockTop - foot) * (row / rows) + lift;
    };
    // How far the foot of a stratum stands out: more toward the cliff's foot, never at a pinned end.
    const bulge = (stop: number, row: number) => {
        if (row >= rows || !free(stop)) return 0;
        const [x, , z] = place(stop, 0, 0);
        return 0.04 + grain(x, row, z, 3) * 0.14 + (1 - row / rows) * 0.12;
    };
    // The top stratum leans all the way back to the edge, where the lip or the ground above begins.
    const lean = (stop: number, row: number) => row >= rows - 1 ? 0 : Math.max(0, bulge(stop, row) - STRATA_SLANT);
    const foot = (stop: number, row: number) => place(stop, height(stop, row), Math.min(bulge(stop, row), row > 0 ? lean(stop, row - 1) : Infinity));
    const head = (stop: number, row: number) => place(stop, height(stop, row + 1), lean(stop, row));
    for (let row = 0; row < rows; row++) {
        const band = stratum(style.tones, (height(0, row) + height(0, row + 1)) / 2);
        const dark = 0.68 + 0.32 * (row / rows);
        for (let stop = 0; stop < last; stop++) {
            const tone = (s: number, r: number, out: number) => shadeColor(band, dark * (0.86 + out * 0.9) * (0.92 + grain(s, r, from[0] + from[2], 7) * 0.12));
            walls.quad([foot(stop, row), foot(stop + 1, row), head(stop + 1, row), head(stop, row)], outward, [
                tone(stop, row, bulge(stop, row)), tone(stop + 1, row, bulge(stop + 1, row)), tone(stop + 1, row, lean(stop + 1, row)), tone(stop, row, lean(stop, row)),
            ]);
            if (row + 1 >= rows) continue;
            // The ledge on top of this stratum, where the next one steps back.
            const depth = Math.max(lean(stop, row) - bulge(stop, row + 1), lean(stop + 1, row) - bulge(stop + 1, row + 1));
            if (depth < 0.01) continue;
            const shelf = shadeColor(mixColor(band, MOSS, 0.35), dark * 1.05);
            walls.quad([head(stop, row), head(stop + 1, row), foot(stop + 1, row + 1), foot(stop, row + 1)], [0, 1, 0], shelf);
        }
    }
    if (style.lip) lip(walls, place, free, rockTop, top, outward, style.lip);
}

/** The grass lip over a cliff: an overhanging edge, darker underneath, between the rock and the ground above. */
function lip(walls: SurfaceBuilder, place: (stop: number, y: number, out: number) => Vec3, free: (stop: number) => boolean, rockTop: number, top: number, outward: Vec3, color: Vec3) {
    const reach = (stop: number) => {
        const [x, , z] = place(stop, 0, 0);
        return free(stop) ? LIP_OUT * (0.6 + grain(x, 9, z, 11) * 0.9) : 0;
    };
    const droop = (stop: number) => top - LIP_DROP * (0.45 + grain(...place(stop, 0, 0), 12) * 0.25);
    for (let stop = 0; stop < ROCK_STOPS.length - 1; stop++) {
        const edge = (s: number) => place(s, droop(s), reach(s));
        walls.quad([place(stop, rockTop, 0), place(stop + 1, rockTop, 0), edge(stop + 1), edge(stop)], [outward[0], -0.6, outward[2]], shadeColor(color, 0.55));
        walls.quad([edge(stop), edge(stop + 1), place(stop + 1, top, 0), place(stop, top, 0)], [outward[0], 1, outward[2]], color);
    }
}
