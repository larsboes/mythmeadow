import { Ground, type GroundKind } from "../../domain/terrain/ground";

/**
 * World units that one terrace level rises. One tile is one unit wide. The 2D view draws a level as
 * `LEVEL_HEIGHT` pixels over a tile depth of `2 * SY` pixels, which is close to this ratio.
 */
export const LEVEL_RISE = 0.75;
/** How far open water sits below the bank around it. */
export const WATER_DROP = 0.16;
/** The bottom of the skirt below a district edge that borders no other district. */
export const SKIRT_BASE = -1.5;

/** One material per surface, so a district draws in a few batches. A new ground kind maps to one row. */
export const Surface = {
    Grass: 0, Path: 1, Water: 2, Sand: 3, Rock: 4, Cliff: 5, Deck: 6, Thicket: 7, Frost: 8, Mist: 9,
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

/** The ground at a world tile, or undefined outside every district. */
export type TileSampler = (wx: number, wz: number) => { readonly kind: GroundKind; readonly level: number } | undefined;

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

/** The ground height at a world point, blended across the corners of its tile. */
export function groundAt(sample: TileSampler, wx: number, wz: number) {
    const tx = Math.floor(wx), tz = Math.floor(wz);
    const corners = tileCorners(sample, tx, tz);
    if (!corners) return 0;
    const [nw, ne, se, sw] = corners;
    const fx = wx - tx, fz = wz - tz;
    const north = nw + (ne - nw) * fx;
    const south = sw + (se - sw) * fx;
    return north + (south - north) * fz;
}

class SurfaceBuilder {
    private readonly floats: number[] = [];
    private readonly indices: number[] = [];

    /** Add a quad. The winding follows `outward`, so the default back-face cull keeps the visible side. */
    quad(points: readonly [Vec3, Vec3, Vec3, Vec3], outward: Vec3, flatNormal = false) {
        const [a, b, c] = points;
        let normal = cross(sub(b, a), sub(c, a));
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
 * Mesh the tiles in `[x0, x1) × [z0, z1)` of world space: a top quad per tile and a wall wherever a tile
 * stands above its neighbor. Positions are world tiles, so every part shares one transform.
 */
export function meshArea(sample: TileSampler, x0: number, z0: number, x1: number, z1: number): Map<Surface, SurfaceMesh> {
    const builders = new Map<Surface, SurfaceBuilder>();
    const surface = (key: Surface) => {
        let builder = builders.get(key);
        if (!builder) builders.set(key, builder = new SurfaceBuilder());
        return builder;
    };
    for (let wz = z0; wz < z1; wz++) {
        for (let wx = x0; wx < x1; wx++) {
            const tile = sample(wx, wz);
            const corners = tile && tileCorners(sample, wx, wz);
            if (!tile || !corners) continue;
            const kind = surfaceOf[tile.kind];
            const [nw, ne, se, sw] = corners;
            surface(kind).quad([[wx, nw, wz], [wx + 1, ne, wz], [wx + 1, se, wz + 1], [wx, sw, wz + 1]], [0, 1, 0]);
            for (const side of sides) {
                const theirs = tileCorners(sample, wx + side.dx, wz + side.dz);
                const bottom = side.theirs.map((i) => theirs ? theirs[i]! : SKIRT_BASE);
                const top = side.mine.map((i) => corners[i]!);
                if (top[0]! <= bottom[0]! && top[1]! <= bottom[1]!) continue;
                const [[ax, az], [bx, bz]] = side.edge;
                // A low bank above water reads as sand; any other drop is a cliff face.
                const neighbor = sample(wx + side.dx, wz + side.dz);
                const bank = neighbor !== undefined && sinks.has(neighbor.kind) && neighbor.level === tile.level;
                const wall = surface(bank ? Surface.Sand : Surface.Cliff);
                wall.quad([
                    [wx + ax, Math.min(top[0]!, bottom[0]!), wz + az],
                    [wx + bx, Math.min(top[1]!, bottom[1]!), wz + bz],
                    [wx + bx, top[1]!, wz + bz],
                    [wx + ax, top[0]!, wz + az],
                ], side.outward, true);
            }
        }
    }
    const meshes = new Map<Surface, SurfaceMesh>();
    for (const [key, builder] of builders) if (!builder.empty) meshes.set(key, builder.build());
    return meshes;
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

/** One drawable part of a district: the tiles of one world chunk with one surface. */
export type DistrictPart = { readonly chunk: string; readonly surface: Surface } & SurfaceMesh;

/** Mesh a whole district in one part per surface. Tests and small districts use this form. */
export function meshDistrict(sample: TileSampler, [ox, oz]: readonly [number, number], size: number) {
    return meshArea(sample, ox, oz, ox + size, oz + size);
}

/**
 * Mesh a district split along world chunks, so the renderer can cull each chunk on its own.
 * Each chunk keeps one mesh per surface.
 */
export function meshDistrictParts(sample: TileSampler, [ox, oz]: readonly [number, number], size: number, chunkSize: number): DistrictPart[] {
    const parts: DistrictPart[] = [];
    const first = (value: number) => Math.floor(value / chunkSize) * chunkSize;
    for (let cz = first(oz); cz < oz + size; cz += chunkSize) {
        for (let cx = first(ox); cx < ox + size; cx += chunkSize) {
            const x0 = Math.max(cx, ox), z0 = Math.max(cz, oz);
            const x1 = Math.min(cx + chunkSize, ox + size), z1 = Math.min(cz + chunkSize, oz + size);
            for (const [surface, mesh] of meshArea(sample, x0, z0, x1, z1)) parts.push({ chunk: `${cx},${cz}`, surface, ...mesh });
        }
    }
    return parts;
}
