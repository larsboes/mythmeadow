import type { Tile } from "../map";
import { generateMeadowFoliage, type GladeFeature, type TreeSpec } from "../meadow-gen";
import { findFalls, isRocky, type Fall } from "./analysis";
import { Ground } from "./ground";
import { canClimb, parseTerrain, type TerrainGrid, type TerrainSource, type TerrainTile } from "./grid";
import { spanTiles, validateSpans, type Span } from "./spans";

type TileRule = (x: number, z: number) => boolean;

export type RegionConfig = {
    readonly name: string;
    /** World tile of the district's north-west corner. Districts must not overlap. */
    readonly origin: Tile;
    /** Fast-travel arrival tile. */
    readonly arrival: Tile;
    readonly terrain: TerrainSource;
    /** Rope bridges that walkers cross above lower ground. See `Span`. */
    readonly spans?: readonly Span[];
    readonly seed: number;
    /** Tiles the scenery generator must keep reachable from the arrival tile. */
    readonly targets: readonly Tile[];
    /** Tiles kept free of scenery. Defaults to the arrival and the targets. */
    readonly reserved?: readonly Tile[];
    /** Fixed collision that is not ground, such as building footprints. */
    readonly isBlocked?: TileRule;
    /** Ground the scenery generator leaves empty, but players may still cross. */
    readonly keepClear?: TileRule;
    readonly scenery: {
        readonly trees: number;
        readonly bushes?: number;
        readonly features?: number;
        readonly hills?: number;
        readonly treeSpacing?: number;
    };
};

export type Region = {
    readonly name: string;
    readonly size: number;
    readonly origin: Tile;
    readonly arrival: Tile;
    readonly terrain: TerrainGrid;
    readonly trees: readonly TreeSpec[];
    readonly bushes: readonly Tile[];
    readonly features: readonly GladeFeature[];
    /** Water pouring over terrace drops. */
    readonly falls: readonly Fall[];
    /** Worn routes: paths, bridges, boardwalks, and stairs. */
    isPath: TileRule;
    /** Open water. Bridges stand over water but are not water for movement. */
    isWater: TileRule;
    /** Planked tiles: bridges and boardwalks. */
    isBridge: TileRule;
    isWalkable: TileRule;
    tile(x: number, z: number): TerrainTile | undefined;
    /** Rope bridges in this district; empty when it has none. */
    spans: readonly Span[];
};

type Footprint = { readonly origin: Tile; readonly terrain: TerrainGrid };

/** Every defined district's terrain, so scenery can see across borders. Filled as regions are defined. */
const footprints: Footprint[] = [];

function groundAt(wx: number, wz: number): TerrainTile | undefined {
    for (const { origin: [ox, oz], terrain } of footprints) {
        const x = wx - ox, z = wz - oz;
        if (!terrain.inside(x, z)) continue;
        return terrain.is(x, z, "walk") ? { kind: terrain.kind(x, z)!, level: terrain.level(x, z) } : undefined;
    }
}

/**
 * Border gaps: edge tiles a player can step across into another district, plus the tile behind each,
 * so scenery never plugs a crossing that the terrain leaves open.
 */
function borderGaps({ origin: [ox, oz], terrain }: Footprint): Tile[] {
    const gaps: Tile[] = [];
    const { size } = terrain;
    for (let i = 0; i < size; i++) {
        for (const [x, z, dx, dz] of [[i, 0, 0, -1], [i, size - 1, 0, 1], [0, i, -1, 0], [size - 1, i, 1, 0]] as const) {
            if (!terrain.is(x, z, "walk")) continue;
            const across = groundAt(ox + x + dx, oz + z + dz);
            if (!across || !canClimb({ kind: terrain.kind(x, z)!, level: terrain.level(x, z) }, across)) continue;
            gaps.push([x, z], [x - dx, z - dz]);
        }
    }
    return gaps;
}

/**
 * Build one district: parse its terrain now, and grow scenery on first use. By then every district
 * is defined, so the scenery can keep border gaps open on both sides.
 */
export function defineRegion(config: RegionConfig): Region {
    const terrain = parseTerrain(config.terrain);
    const spans = config.spans ?? [];
    validateSpans(spans, terrain, config.name);
    const { size } = terrain;
    const footprint = { origin: config.origin, terrain };
    footprints.push(footprint);
    const isPath: TileRule = (x, z) => terrain.is(x, z, "route");
    const isWater: TileRule = (x, z) => terrain.kind(x, z) === Ground.Water;
    const isBridge: TileRule = (x, z) => terrain.is(x, z, "deck");
    const tile = (x: number, z: number): TerrainTile | undefined => {
        const kind = terrain.kind(x, z);
        return kind === undefined ? undefined : { kind, level: terrain.level(x, z) };
    };
    const blocked = config.isBlocked ?? (() => false);
    let grown: { meadow: ReturnType<typeof generateMeadowFoliage>; solids: Set<number> } | undefined;
    const scenery = () => {
        if (grown) return grown;
        const meadow = generateMeadowFoliage({
            seed: config.seed,
            size,
            arrival: config.arrival,
            targets: config.targets,
            isPath,
            isWater,
            // Gated ground counts as passable, so scenery never seals off what a gate guards.
            isBlocked: (x, z) => blocked(x, z) || Boolean(config.keepClear?.(x, z)) ||
                (!terrain.is(x, z, "walk") && !terrain.gate(x, z)),
            isOpen: (x, z) => terrain.is(x, z, "open"),
            canStep: (fx, fz, tx, tz) => canClimb(tile(fx, fz)!, tile(tx, tz)!),
            isRocky: (x, z) => isRocky(terrain, x, z),
            reserved: [...config.reserved ?? [config.arrival, ...config.targets], ...borderGaps(footprint), ...spanTiles(spans)],
            treeTarget: config.scenery.trees,
            bushTarget: config.scenery.bushes,
            featureTarget: config.scenery.features,
            hillTarget: config.scenery.hills,
            minTreeSpacing: config.scenery.treeSpacing,
        });
        const solids = new Set([...meadow.trees, ...meadow.bushes, ...meadow.solidFeatures].map(([x, z]) =>
            Math.floor(x) + Math.floor(z) * size,
        ));
        grown = { meadow, solids };
        return grown;
    };
    return {
        name: config.name,
        size,
        origin: config.origin,
        arrival: config.arrival,
        terrain,
        get trees() { return scenery().meadow.trees; },
        get bushes() { return scenery().meadow.bushes; },
        get features() { return scenery().meadow.features; },
        falls: findFalls(terrain),
        isPath,
        isWater,
        isBridge,
        isWalkable: (x, z) => terrain.is(x, z, "walk") && !blocked(x, z) && !scenery().solids.has(x + z * size),
        tile,
        spans,
    };
}
