import type { Tile } from "./map";
import { generateMeadowFoliage, type GladeFeature, type TreeSpec } from "./meadow-gen";

export const OUTER_SIZE = 24;

type OuterConfig = {
    seed: number;
    entry: Tile;
    targets: readonly Tile[];
    isPath: (x: number, z: number) => boolean;
    isWater: (x: number, z: number) => boolean;
    isBridge?: (x: number, z: number) => boolean;
    treeTarget?: number;
    hillTarget?: number;
    featureTarget?: number;
};

export type OuterRegion = {
    size: number;
    entry: Tile;
    trees: readonly TreeSpec[];
    features: readonly GladeFeature[];
    isPath: (x: number, z: number) => boolean;
    isWater: (x: number, z: number) => boolean;
    isBridge: (x: number, z: number) => boolean;
    isWalkable: (x: number, z: number) => boolean;
};

function buildOuterRegion(config: OuterConfig): OuterRegion {
    const isBridge = config.isBridge ?? (() => false);
    const meadow = generateMeadowFoliage({
        seed: config.seed,
        size: OUTER_SIZE,
        arrival: config.entry,
        targets: config.targets,
        isPath: (x, z) => config.isPath(x, z) || isBridge(x, z),
        isWater: (x, z) => config.isWater(x, z) && !isBridge(x, z),
        reserved: [config.entry, ...config.targets],
        treeTarget: config.treeTarget ?? 26,
        hillTarget: config.hillTarget ?? 5,
        featureTarget: config.featureTarget ?? 10,
        minTreeSpacing: 2.55,
    });
    const blocked = new Set([...meadow.trees, ...meadow.solidFeatures].map(([x, z]) =>
        Math.floor(x) + Math.floor(z) * OUTER_SIZE,
    ));
    return {
        size: OUTER_SIZE,
        entry: config.entry,
        trees: meadow.trees,
        features: meadow.features,
        isPath: config.isPath,
        isWater: config.isWater,
        isBridge,
        isWalkable: (x: number, z: number) =>
            x >= 0 && z >= 0 && x < OUTER_SIZE && z < OUTER_SIZE &&
            (!config.isWater(x, z) || isBridge(x, z)) && !blocked.has(x + z * OUTER_SIZE),
    };
}

export const orchardUplands = buildOuterRegion({
    seed: 0x04c4a4d,
    entry: [0, 12],
    targets: [[14, 0], [23, 12], [19, 6], [10, 19], [19, 15]],
    isPath: (x, z) => (z === 12) || (x === 14 && z <= 12) || (z === 6 && x >= 14 && x <= 19) || (x === 10 && z >= 12 && z <= 19),
    isWater: (x, z) => x === 17 && z >= 13 && z <= 21,
    isBridge: (x, z) => x === 17 && z === 15,
});

export const cloverHollow = buildOuterRegion({
    seed: 0xc107e4,
    entry: [OUTER_SIZE - 1, 12],
    targets: [[14, OUTER_SIZE - 1], [6, 18], [8, 5], [4, 14]],
    isPath: (x, z) => (z === 12 && x >= 8) || (x === 8 && z >= 5 && z <= 12) || (x === 14 && z >= 12) || (z === 18 && x >= 6 && x <= 14),
    isWater: (x, z) => z === 9 && x >= 2 && x <= 12,
    isBridge: (x, z) => x === 8 && z === 9,
});

export const highlandPines = buildOuterRegion({
    seed: 0x41641a4d,
    entry: [10, OUTER_SIZE - 1],
    targets: [[10, 0], [OUTER_SIZE - 1, 10], [4, 8], [18, 10], [12, 6]],
    isPath: (x, z) => x === 10 || (z === 8 && x >= 4 && x <= 10) || (z === 10 && x >= 10),
    isWater: (x, z) => x >= 14 && x <= 16 && z >= 5 && z <= 8,
    hillTarget: 6,
});

export const suncrestRidge = buildOuterRegion({
    seed: 0x504c4e57,
    entry: [14, OUTER_SIZE - 1],
    targets: [[0, 20], [7, 6], [18, 6]],
    isPath: (x, z) => (x === 14 && z >= 6) || (z === 20 && x <= 14) || (z === 6 && x >= 7 && x <= 18),
    isWater: (x, z) => x >= 5 && x <= 7 && z >= 10 && z <= 13,
    hillTarget: 6,
});

export const whisperingFen = buildOuterRegion({
    seed: 0x94159e4,
    entry: [0, 12],
    targets: [[18, 6], [9, 5], [9, 18]],
    isPath: (x, z) => (z === 12 && x <= 18) || (x === 9 && z >= 5 && z <= 18) || (x === 18 && z >= 6 && z <= 15),
    isWater: (x, z) => (x === 13 && z >= 4 && z <= 19) || (z === 16 && x >= 4 && x <= 8),
    isBridge: (x, z) => x === 13 && z === 12,
    treeTarget: 24,
});

export const briarwoodVale = buildOuterRegion({
    seed: 0xb41a40d,
    entry: [14, 0],
    targets: [[OUTER_SIZE - 1, 19], [5, 10], [6, 19]],
    isPath: (x, z) => (x === 14 && z <= 19) || (z === 19 && x >= 6) || (z === 10 && x >= 5 && x <= 14),
    isWater: (x, z) => x === 8 && z >= 4 && z <= 14,
    isBridge: (x, z) => x === 8 && z === 10,
    treeTarget: 28,
});

export const frostpeakPass = buildOuterRegion({
    seed: 0xf40579e,
    entry: [10, OUTER_SIZE - 1],
    targets: [[5, 6], [17, 6], [4, 14]],
    isPath: (x, z) => (x === 10 && z >= 6) || (z === 6 && x >= 5 && x <= 17) || (z === 14 && x >= 4 && x <= 10),
    isWater: (x, z) => x >= 14 && x <= 16 && z >= 11 && z <= 15,
    treeTarget: 22,
    hillTarget: 8,
});
