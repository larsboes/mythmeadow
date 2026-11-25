import type { StyleShop } from "./characters";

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

export const Zone = { Farm: 0, Willowbank: 1, LanternReach: 2 } as const;
export const TRAIL_SIZE = 13;
export const FARM_GATE = [3, 8] as const;
export const TRAIL_GATE = [6, 0] as const;
export const TRAIL_CROSSING = [12, 6] as const;

export const TRAIL_TREES = [
    [0.5, 1.5, 44], [1.3, 2.5, 40], [3.2, 1.7, 45], [4.65, 0.5, 40],
    [8.4, 0.6, 41], [10.65, 1.5, 47], [11.7, 2.0, 36], [0.55, 7.5, 41],
    [1.4, 9.2, 45], [3.6, 11.45, 41], [5.5, 12.4, 43], [8.3, 12.6, 44],
    [10.7, 11.8, 41], [12.4, 9.4, 43], [12.4, 11.65, 47],
] as const;

export const TRAIL_LANDMARKS = [
    {
        tile: [3, 4] as Tile, name: "The flood marker",
        detail: "Three cuts show where the spring rose. The highest mark is freshly scraped.",
    },
    {
        tile: [10, 8] as Tile, name: "Ferry lookout",
        detail: "Across the shallows, a ferry rope still points toward a settlement upstream.",
    },
    {
        tile: [6, 10] as Tile, name: "The bellstone",
        detail: "A hollow stone rings when the current rises. A pair of tiny tracks leads into the mist.",
    },
] as const;

export const styleShops = [
    { kind: "tailor", tile: [5, 2], name: "Vale & Hem", keeper: "Ellis Vale", sign: "Tailor",
        welcome: "Try on a coat. A good fit should feel as easy as walking the trail.", roof: "#6b523b", awning: "#8a5c48" },
    { kind: "salon", tile: [5, 5], name: "The Copper Comb", keeper: "Vera Ash", sign: "Salon",
        welcome: "Take a seat and try a style. I can work with any length.", roof: "#594b55", awning: "#a07071" },
] as const satisfies readonly { kind: StyleShop; tile: Tile; name: string; keeper: string; sign: string;
    welcome: string; roof: string; awning: string }[];

export function styleShopNear(zone: number, x: number, z: number) {
    return zone === Zone.Willowbank ? styleShops.findIndex(({ tile }) =>
        Math.abs(x - tile[0]) + Math.abs(z - tile[1]) === 1) : -1;
}

export function isTrailBridge(x: number, z: number) {
    return z === 6 && x >= 6 && x <= 12;
}

export function isTrailWater(x: number, z: number) {
    return x === 7 || (z >= 8 && x >= 8 && x <= 9);
}

export function isTrailPath(x: number, z: number) {
    return x === 6 || z === 4 && x >= 3 && x <= 6 ||
        z === 6 && x >= 7 || x === 10 && z >= 6 && z <= 8;
}

const trailBlocked = new Set(TRAIL_TREES.map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * TRAIL_SIZE,
));

export function isTrailWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < TRAIL_SIZE && z < TRAIL_SIZE &&
        (!isTrailWater(x, z) || isTrailBridge(x, z)) &&
        !trailBlocked.has(x + z * TRAIL_SIZE) &&
        !styleShops.some(({ tile }) => tile[0] === x && tile[1] === z);
}

export const REACH_SIZE = 17;
export const WILLOW_EXIT = [6, 12] as const;
export const REACH_ENTRY = [8, 0] as const;

export const REACH_TREES = [
    [1.4, 1.3, 45], [3.5, 2.5, 42], [6.3, 1.1, 38], [10.4, 2.7, 44],
    [13.5, 2.4, 45], [15.0, 3.1, 43], [1.5, 7.4, 48], [3.1, 10.6, 44],
    [6.5, 12.3, 37], [9.4, 13.3, 41], [11.6, 15.7, 44], [14.6, 14.8, 42],
    [15.9, 8.6, 40], [14.2, 6.1, 48], [2.6, 14.6, 47],
] as const;

export const REACH_LANDMARKS = [
    { tile: [4, 5] as Tile, name: "The lantern cairn", detail: "Hollow lanterns mark a route used by the valley's old night ferries." },
    { tile: [13, 11] as Tile, name: "The shuttered shrine", detail: "A carved creek map continues beyond the shrine. One channel ends at the farm." },
] as const;

export function isReachBridge(x: number, z: number) {
    return z === 10 && x >= 10 && x <= 13;
}

export function isReachWater(x: number, z: number) {
    return (x === 11 && z >= 6) || (x >= 4 && x <= 6 && z >= 8 && z <= 10);
}

export function isReachPath(x: number, z: number) {
    return x === 8 || z === 5 && x >= 4 && x <= 8 || z === 10 && x >= 8 && x <= 14;
}

const reachBlocked = new Set(REACH_TREES.map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * REACH_SIZE,
));

export function isReachWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < REACH_SIZE && z < REACH_SIZE &&
        (!isReachWater(x, z) || isReachBridge(x, z)) && !reachBlocked.has(x + z * REACH_SIZE);
}

export const regionLandmarks = [
    ...TRAIL_LANDMARKS.map((landmark) => ({ ...landmark, zone: Zone.Willowbank })),
    ...REACH_LANDMARKS.map((landmark) => ({ ...landmark, zone: Zone.LanternReach })),
];

export function landmarkNear(zone: number, x: number, z: number, discovered: number) {
    return regionLandmarks.findIndex((landmark, index) =>
        landmark.zone === zone && !(discovered & (1 << index)) &&
        Math.abs(x - landmark.tile[0]) + Math.abs(z - landmark.tile[1]) <= 1,
    );
}
