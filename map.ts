export const FARM_SIZE = 9;

export type Tile = readonly [x: number, z: number];

export const CROP_TILE = [6, 5] as const;
export const SPAWN_TILES = [[3, 4], [4, 4], [3, 5], [2, 4]] as const;
export const COTTAGE = { x: 2, z: 1.35, width: 1.7, depth: 1.6 };
export const TREES = [
    [0.7, 1.2, 51], [1.7, 0.5, 45], [4.8, 0.6, 49], [6.1, 0.8, 60],
    [7.0, 1.8, 44], [0.7, 5.8, 54], [1.0, 7.1, 46], [6.5, 8.0, 45],
] as const;
export const BUSHES = [[2.7, 7.7], [4.8, 7.5], [0.9, 3.3], [6.55, 3.55]] as const;

export function isWater(x: number, z: number) {
    return x === 8 || (x === 7 && z >= 6);
}

export function isPath(x: number, z: number) {
    return (z === 4 && x < 7) || (x === 3 && z > 4);
}

const blocked = new Set([...TREES, ...BUSHES].map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * FARM_SIZE,
));

export function isWalkable(x: number, z: number) {
    return (
        Number.isInteger(x) && Number.isInteger(z) &&
        x >= 0 && z >= 0 && x < FARM_SIZE && z < FARM_SIZE &&
        !isWater(x, z) && !blocked.has(x + z * FARM_SIZE) &&
        !(x === CROP_TILE[0] && z === CROP_TILE[1]) &&
        !(x < COTTAGE.x + COTTAGE.width && x + 1 > COTTAGE.x &&
          z < COTTAGE.z + COTTAGE.depth && z + 1 > COTTAGE.z)
    );
}

export function isNearCrop(x: number, z: number) {
    return Math.abs(x - CROP_TILE[0]) + Math.abs(z - CROP_TILE[1]) === 1;
}
