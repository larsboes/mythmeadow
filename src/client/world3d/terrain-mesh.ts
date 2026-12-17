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

/** Each side a stair can climb toward, with the tile corners on that side set high. */
const climbs = [
    { dx: 0, dz: -1, high: [true, true, false, false] }, { dx: 1, dz: 0, high: [false, true, true, false] },
    { dx: 0, dz: 1, high: [false, false, true, true] }, { dx: -1, dz: 0, high: [true, false, false, true] },
] as const;

/** The side a stair tile climbs toward: its first neighbor one level up. Undefined for other tiles. */
export function stairClimb(sample: TileSampler, wx: number, wz: number) {
    const tile = sample(wx, wz);
    if (tile?.kind !== Ground.Stairs) return undefined;
    return climbs.find(({ dx, dz }) => sample(wx + dx, wz + dz)?.level === tile.level + 1);
}

/** The four corner heights of a world tile. Stairs slope up toward their higher walkable neighbor. */
export function tileCorners(sample: TileSampler, wx: number, wz: number): Corners | undefined {
    const tile = sample(wx, wz);
    if (!tile) return undefined;
    const top = tile.level * LEVEL_RISE - (sinks.has(tile.kind) ? WATER_DROP : 0);
    const climb = stairClimb(sample, wx, wz);
    if (!climb) return [top, top, top, top];
    const high = (tile.level + 1) * LEVEL_RISE;
    const [nw, ne, se, sw] = climb.high.map((up) => up ? high : top) as [number, number, number, number];
    return [nw, ne, se, sw];
}
