import type { Tile } from "../map";
import { generateMeadowFoliage, type GladeFeature, type TreeSpec } from "../meadow-gen";
import { findFalls, isRocky, type Fall } from "./analysis";
import { Ground } from "./ground";
import { canClimb, parseTerrain, type TerrainGrid, type TerrainSource, type TerrainTile } from "./grid";

type TileRule = (x: number, z: number) => boolean;

export type RegionConfig = {
    readonly name: string;
    /** World tile of the district's north-west corner. Districts must not overlap. */
    readonly origin: Tile;
    /** Fast-travel arrival tile. */
    readonly arrival: Tile;
    readonly terrain: TerrainSource;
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
};

/** Build one district: parse its terrain, then grow scenery that keeps every target reachable. */
export function defineRegion(config: RegionConfig): Region {
    const terrain = parseTerrain(config.terrain);
    const { size } = terrain;
    const isPath: TileRule = (x, z) => terrain.is(x, z, "route");
    const isWater: TileRule = (x, z) => terrain.kind(x, z) === Ground.Water;
    const isBridge: TileRule = (x, z) => terrain.is(x, z, "deck");
    const tile = (x: number, z: number): TerrainTile | undefined => {
        const kind = terrain.kind(x, z);
        return kind === undefined ? undefined : { kind, level: terrain.level(x, z) };
    };
    const blocked = config.isBlocked ?? (() => false);
    const meadow = generateMeadowFoliage({
        seed: config.seed,
        size,
        arrival: config.arrival,
        targets: config.targets,
        isPath,
        isWater,
        isBlocked: (x, z) => blocked(x, z) || Boolean(config.keepClear?.(x, z)) || !terrain.is(x, z, "walk"),
        isOpen: (x, z) => terrain.is(x, z, "open"),
        canStep: (fx, fz, tx, tz) => canClimb(tile(fx, fz)!, tile(tx, tz)!),
        isRocky: (x, z) => isRocky(terrain, x, z),
        reserved: config.reserved ?? [config.arrival, ...config.targets],
        treeTarget: config.scenery.trees,
        bushTarget: config.scenery.bushes,
        featureTarget: config.scenery.features,
        hillTarget: config.scenery.hills,
        minTreeSpacing: config.scenery.treeSpacing,
    });
    const solids = new Set([...meadow.trees, ...meadow.bushes, ...meadow.solidFeatures].map(([x, z]) =>
        Math.floor(x) + Math.floor(z) * size,
    ));
    return {
        name: config.name,
        size,
        origin: config.origin,
        arrival: config.arrival,
        terrain,
        trees: meadow.trees,
        bushes: meadow.bushes,
        features: meadow.features,
        falls: findFalls(terrain),
        isPath,
        isWater,
        isBridge,
        isWalkable: (x, z) => terrain.is(x, z, "walk") && !blocked(x, z) && !solids.has(x + z * size),
        tile,
    };
}
