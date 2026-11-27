import { Ground, groundLegend, groundTraits, type GateKey, type GroundKind, type GroundTraits } from "./ground";

/** Authored rows are indexed [z][x]: row 0 is the north edge, column 0 the west edge. */
export type TerrainSource = {
    readonly rows: readonly string[];
    /** Optional digit rows with the same shape. A missing map is level 0 everywhere. */
    readonly levels?: readonly string[];
};

export type TerrainGrid = {
    readonly size: number;
    readonly maxLevel: number;
    inside(x: number, z: number): boolean;
    /** Ground kind, or undefined outside the district. */
    kind(x: number, z: number): GroundKind | undefined;
    /** Terrace level; tiles outside the district report 0. */
    level(x: number, z: number): number;
    /** A ground trait such as `walk` or `water`; false outside the district. */
    is(x: number, z: number, trait: Exclude<keyof GroundTraits, "gate">): boolean;
    /** The ability that opens this tile, if it is gated. */
    gate(x: number, z: number): GateKey | undefined;
};

/** Parse authored rows into a square grid. Throws on a shape or legend error, so a bad map fails at import. */
export function parseTerrain({ rows, levels }: TerrainSource): TerrainGrid {
    const size = rows.length;
    const kinds = new Uint8Array(size * size);
    const heights = new Uint8Array(size * size);
    rows.forEach((row, z) => {
        if (row.length !== size) throw new Error(`Terrain row ${z} has ${row.length} tiles; expected ${size}.`);
        for (let x = 0; x < size; x++) {
            const kind = groundLegend[row[x]!];
            if (kind === undefined) throw new Error(`Terrain row ${z} has unknown tile "${row[x]}" at x ${x}.`);
            kinds[x + z * size] = kind;
        }
    });
    if (levels) {
        if (levels.length !== size) throw new Error(`Level map has ${levels.length} rows; expected ${size}.`);
        levels.forEach((row, z) => {
            if (!/^\d+$/.test(row) || row.length !== size) throw new Error(`Level row ${z} must be ${size} digits.`);
            for (let x = 0; x < size; x++) heights[x + z * size] = row.charCodeAt(x) - 48;
        });
    }
    const inside = (x: number, z: number) =>
        Number.isInteger(x) && Number.isInteger(z) && x >= 0 && z >= 0 && x < size && z < size;
    const kind = (x: number, z: number) => inside(x, z) ? kinds[x + z * size] as GroundKind : undefined;
    return {
        size,
        maxLevel: Math.max(0, ...heights),
        inside,
        kind,
        level: (x, z) => inside(x, z) ? heights[x + z * size]! : 0,
        is: (x, z, trait) => {
            const k = kind(x, z);
            return k !== undefined && groundTraits[k][trait];
        },
        gate: (x, z) => {
            const k = kind(x, z);
            return k === undefined ? undefined : groundTraits[k].gate;
        },
    };
}

/** One tile's ground and level, enough to apply the climbing rule. */
export type TerrainTile = { readonly kind: GroundKind; readonly level: number };

/**
 * The climbing rule: a step keeps its level, or changes it by one when the lower tile is stairs.
 * A stairs tile at level L therefore joins L and L + 1; chains of stairs climb further.
 */
export function canClimb(from: TerrainTile, to: TerrainTile) {
    const rise = to.level - from.level;
    if (rise === 0) return true;
    if (Math.abs(rise) !== 1) return false;
    return (rise > 0 ? from : to).kind === Ground.Stairs;
}

/** Visual standing height in levels; stairs put a walker halfway up. */
export function standingLevel(tile: TerrainTile | undefined) {
    if (!tile) return 0;
    return tile.level + (tile.kind === Ground.Stairs ? .5 : 0);
}
