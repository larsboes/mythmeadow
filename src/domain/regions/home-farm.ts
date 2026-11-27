import type { Tile } from "../map";
import { defineRegion } from "../terrain/region";

export const FARM_SIZE = 24;
export const CROP_TILE = [6, 5] as const;
export const SPAWN_TILES = [[3, 4], [4, 4], [3, 5], [2, 4]] as const;
export const COTTAGE = { x: 2, z: 1.35, width: 1.7, depth: 1.6 };
export const FARM_GATE = [3, FARM_SIZE - 1] as const;

function insideCottage(x: number, z: number, pad = 0) {
    return x < COTTAGE.x + COTTAGE.width + pad && x + 1 > COTTAGE.x - pad &&
        z < COTTAGE.z + COTTAGE.depth + pad && z + 1 > COTTAGE.z - pad;
}

const isCrop = (x: number, z: number) => x === CROP_TILE[0] && z === CROP_TILE[1];

export const homeFarm = defineRegion({
    name: "Home Farm",
    origin: [0, 0],
    arrival: SPAWN_TILES[0],
    seed: 0xfab1e01,
    terrain: {
        rows: [
            "........~.=.............",
            "........~.=.............",
            ".......=+===============",
            "........~...............",
            "=======.~...............",
            "...=....~...............",
            "...=...~~...............",
            "...=...~~...............",
            "...=...~~...............",
            "...=...~~...............",
            "...=...~~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
            "...=....~...............",
        ],
    },
    targets: [FARM_GATE, [6, 6], [12, 9], [10, 5], [1, 4], [5, 7], [10, 4], [11, 9], [15, 4], [14, 15]],
    reserved: [
        ...SPAWN_TILES, FARM_GATE, [FARM_GATE[0] - 1, FARM_GATE[1]], [9, 2], [12, 9],
        [0, 4], [FARM_SIZE - 1, 2], [10, 0], [10, 1],
        CROP_TILE, [4, 5], [5, 5], [4, 6], [5, 6], [6, 6], [10, 5],
        [3, 3], [7, 3], [5, 2], [4, 7], [7, 4], [7, 5], [8, 2],
        [1, 4], [5, 7], [10, 4], [11, 9], [15, 4], [14, 15],
    ] satisfies Tile[],
    isBlocked: (x, z) => isCrop(x, z) || insideCottage(x, z),
    keepClear: (x, z) => insideCottage(x, z, 1),
    scenery: { trees: 32, bushes: 16, features: 10, hills: 4 },
});
