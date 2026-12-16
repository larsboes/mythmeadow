import { Ground, type GroundKind } from "../../domain/terrain/ground";

/**
 * World units that one terrace level rises. One tile is one unit wide. The 2D view draws a level as
 * `LEVEL_HEIGHT` pixels over a tile depth of `2 * SY` pixels, which is close to this ratio.
 */
export const LEVEL_RISE = 0.75;
/** How far the water surface sits below the bank around it. */
export const WATER_DROP = 0.16;
/** How far a water bed sinks below its bank, under the water surface. */
export const WATER_BED = 0.45;
/** The bottom of the skirt below a district edge that borders no other district. */
export const SKIRT_BASE = -1.5;

/** One material per surface, so a district draws in a few batches. A new ground kind maps to one row. */
export const Surface = {
    Grass: 0, Path: 1, Water: 2, Sand: 3, Rock: 4, Cliff: 5, Deck: 6, Thicket: 7, Frost: 8, Mist: 9,
    /** The blended ground of every kind, colored per vertex. */
    Ground: 10,
} as const;
export type Surface = typeof Surface[keyof typeof Surface];
export const surfaceCount = Object.keys(Surface).length;

const surfaceOf: Readonly<Record<GroundKind, Surface>> = {
    [Ground.Grass]: Surface.Grass,
    [Ground.Path]: Surface.Path,
    [Ground.Water]: Surface.Water,
    [Ground.Bridge]: Surface.Deck,
    [Ground.Deck]: Surface.Deck,
    [Ground.Sand]: Surface.Sand,
    [Ground.Thicket]: Surface.Thicket,
    [Ground.Rock]: Surface.Rock,
    [Ground.Stairs]: Surface.Path,
    [Ground.Briar]: Surface.Thicket,
    [Ground.Ford]: Surface.Water,
    [Ground.Frost]: Surface.Frost,
    [Ground.Mist]: Surface.Mist,
    [Ground.Wake]: Surface.Water,
};

const sinks = new Set<GroundKind>([Ground.Water, Ground.Ford, Ground.Wake]);

/** Ground kinds that hold water: their surface sits `WATER_DROP` below the bank. */
export function isSink(kind: GroundKind) {
    return sinks.has(kind);
}

/** The ground at a world tile, or undefined outside every district. */
export type TileSampler = (wx: number, wz: number) => { readonly kind: GroundKind; readonly level: number; readonly zone?: number } | undefined;

/** Picks the tiles of an area that one mesh draws. Lookups still read every tile around them. */
export type Owns = (wx: number, wz: number) => boolean;

/** Typed arrays in Shallot's packed vertex layout: position, u, normal, v (eight floats per vertex). */
export type SurfaceMesh = { readonly vertices: Float32Array; readonly indices: Uint32Array };

export const FLOATS_PER_VERTEX = 8;

type Corners = readonly [nw: number, ne: number, se: number, sw: number];
type Vec3 = readonly [number, number, number];

/** The four corner heights of a world tile. Stairs slope up toward their higher walkable neighbor. */
export function tileCorners(sample: TileSampler, wx: number, wz: number): Corners | undefined {
    const tile = sample(wx, wz);
    if (!tile) return undefined;
    const top = tile.level * LEVEL_RISE - (sinks.has(tile.kind) ? WATER_DROP : 0);
    if (tile.kind !== Ground.Stairs) return [top, top, top, top];
    const high = (tile.level + 1) * LEVEL_RISE;
    const up = (dx: number, dz: number) => sample(wx + dx, wz + dz)?.level === tile.level + 1;
    if (up(0, -1)) return [high, high, top, top];
    if (up(1, 0)) return [top, high, high, top];
    if (up(0, 1)) return [top, top, high, high];
    if (up(-1, 0)) return [high, top, top, high];
    return [top, top, top, top];
}

class SurfaceBuilder {
    private readonly floats: number[] = [];
    private readonly indices: number[] = [];

    /** Add a quad. The winding follows `outward`, so the default back-face cull keeps the visible side. */
    quad(points: readonly [Vec3, Vec3, Vec3, Vec3], outward: Vec3, flatNormal = false) {
        const [a, b, c, d] = points;
        let normal = cross(sub(b, a), sub(c, a));
        // A stair's side is a triangle: two corners meet, and the first half of the quad has no area.
        if (dot(normal, normal) < 1e-12) normal = cross(sub(c, a), sub(d, a));
        if (dot(normal, outward) < 0) {
            points = [points[0], points[3], points[2], points[1]];
            normal = [-normal[0], -normal[1], -normal[2]];
        }
        const [nx, ny, nz] = flatNormal ? outward : normalize(normal);
        const base = this.floats.length / FLOATS_PER_VERTEX;
        for (const [x, y, z] of points) {
            // Planar UVs: tops use x/z, walls use the horizontal run and the height.
            const u = Math.abs(nx) > 0.5 ? z : x;
            const v = Math.abs(ny) > 0.5 ? z : y;
            this.floats.push(x, y, z, u, nx, ny, nz, v);
        }
        this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    get empty() {
        return this.indices.length === 0;
    }

    build(): SurfaceMesh {
        return { vertices: new Float32Array(this.floats), indices: new Uint32Array(this.indices) };
    }
}

// Each side: the neighbor offset, the two corner indices on this tile (in order), and the matching
// corner indices on the neighbor, plus the edge's world positions relative to the tile.
const sides = [
    { dx: 0, dz: -1, mine: [0, 1], theirs: [3, 2], edge: [[0, 0], [1, 0]], outward: [0, 0, -1] },
    { dx: 1, dz: 0, mine: [1, 2], theirs: [0, 3], edge: [[1, 0], [1, 1]], outward: [1, 0, 0] },
    { dx: 0, dz: 1, mine: [2, 3], theirs: [1, 0], edge: [[1, 1], [0, 1]], outward: [0, 0, 1] },
    { dx: -1, dz: 0, mine: [3, 0], theirs: [2, 1], edge: [[0, 1], [0, 0]], outward: [-1, 0, 0] },
] as const;

/**
 * Mesh the cliff walls of the tiles in `[x0, x1) × [z0, z1)`: a wall wherever a tile stands above its
 * neighbor, or above the district skirt. A wall above water reaches down to the water bed.
 */
export function meshWalls(sample: TileSampler, x0: number, z0: number, x1: number, z1: number, owns?: Owns): SurfaceMesh | undefined {
    const walls = new SurfaceBuilder();
    for (let wz = z0; wz < z1; wz++) {
        for (let wx = x0; wx < x1; wx++) {
            const corners = owns && !owns(wx, wz) ? undefined : tileCorners(sample, wx, wz);
            if (!corners) continue;
            for (const side of sides) {
                const neighbor = sample(wx + side.dx, wz + side.dz);
                const theirs = tileCorners(sample, wx + side.dx, wz + side.dz);
                const bed = neighbor && sinks.has(neighbor.kind) ? WATER_BED : 0;
                const bottom = side.theirs.map((i) => theirs ? theirs[i]! - bed : SKIRT_BASE);
                const top = side.mine.map((i) => corners[i]!);
                if (top[0]! <= bottom[0]! && top[1]! <= bottom[1]!) continue;
                // Level ground meets without a wall. A stair still needs its side, which rises above the neighbor.
                const here = sample(wx, wz)!;
                if (neighbor && neighbor.level === here.level && here.kind !== Ground.Stairs) continue;
                const [[ax, az], [bx, bz]] = side.edge;
                const from: Vec3 = [wx + ax, Math.min(top[0]!, bottom[0]!), wz + az], to: Vec3 = [wx + bx, Math.min(top[1]!, bottom[1]!), wz + bz];
                const level = top[0] === top[1] && here.kind !== Ground.Stairs;
                if (level && top[0]! - Math.max(from[1], to[1]) >= ROCK_MIN) rockFace(walls, from, to, top[0]!, side.outward);
                else walls.quad([from, to, [to[0], top[1]!, to[2]], [from[0], top[0]!, from[2]]], side.outward, true);
            }
        }
    }
    return walls.empty ? undefined : walls.build();
}

/** A wall at least this tall is a rock face. A lower one, such as a stream bank, stays a plain wall. */
const ROCK_MIN = 0.5;
/** Height of one row of rock facets, and the stops along a tile edge where a face bends. */
export const ROCK_ROW = 0.38;
export const ROCK_STOPS = [0, 0.3, 0.7, 1] as const;

/** A repeatable value in 0–1 for a point in the world, so two walls that share an edge agree on it. */
function grain(x: number, y: number, z: number, salt: number) {
    const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt * 19.3) * 43758.5453;
    return value - Math.floor(value);
}

/**
 * A cliff as faceted rock between two foot points and a level top. The top row and both end columns
 * stay on the tile edge, so the face meets the ground above and the faces beside it without a gap.
 * The points between bulge outward, more toward the foot, and every facet takes its own normal.
 */
function rockFace(walls: SurfaceBuilder, from: Vec3, to: Vec3, top: number, outward: Vec3) {
    const rows = Math.max(2, Math.round((top - Math.min(from[1], to[1])) / ROCK_ROW));
    const point = (stop: number, row: number): Vec3 => {
        const inner = stop > 0 && stop < ROCK_STOPS.length - 1, rise = row / rows;
        const along = ROCK_STOPS[stop]! + (inner ? (grain(from[0] + stop, row, from[2], 1) - 0.5) * 0.16 : 0);
        const x = from[0] + (to[0] - from[0]) * along, z = from[2] + (to[2] - from[2]) * along;
        const foot = from[1] + (to[1] - from[1]) * along;
        const lift = row > 0 && row < rows ? (grain(x, row, z, 2) - 0.5) * 0.14 : 0;
        const bulge = inner && row < rows ? 0.06 + grain(x, row, z, 3) * 0.2 + (1 - rise) * 0.14 : 0;
        return [x + outward[0] * bulge, foot + (top - foot) * rise + lift, z + outward[2] * bulge];
    };
    for (let row = 0; row < rows; row++) {
        for (let stop = 0; stop < ROCK_STOPS.length - 1; stop++) {
            walls.quad([point(stop, row), point(stop + 1, row), point(stop + 1, row + 1), point(stop, row + 1)], outward);
        }
    }
}

function sub(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec3): Vec3 {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}
