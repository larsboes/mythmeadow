import type { StyleShop } from "./characters";
import { isWillowParcel, willowParcels } from "./willowbank";

export const FARM_SIZE = 19;

export type Tile = readonly [x: number, z: number];

export const CROP_TILE = [6, 5] as const;
export const SPAWN_TILES = [[3, 4], [4, 4], [3, 5], [2, 4]] as const;
export const COTTAGE = { x: 2, z: 1.35, width: 1.7, depth: 1.6 };
export const TREES = [
    [0.7, 1.2, 51], [1.7, 0.5, 45], [4.8, 0.6, 49], [6.1, 0.8, 60],
    [7.1, 0.7, 44], [0.7, 5.8, 54], [1.0, 7.1, 46], [6.5, 8.0, 45],
    [10.2, 1.4, 52], [11.6, 3.1, 48], [10.8, 7.2, 50], [11.9, 10.4, 46],
    [1.6, 10.5, 49], [4.9, 11.2, 44], [6.7, 10.4, 47],
    [14.2, 1.8, 53], [16.5, 3.2, 49], [15.4, 6.4, 52], [17.3, 8.8, 47],
    [14.8, 12.6, 50], [16.9, 14.8, 54], [12.4, 15.6, 48], [9.8, 16.5, 51],
    [1.4, 14.8, 50], [5.8, 15.2, 46], [1.8, 17.4, 48], [6.4, 17.6, 45],
] as const;
export const BUSHES = [
    [2.7, 7.7], [4.8, 7.5], [0.9, 3.3], [6.55, 3.55],
    [9.6, 5.2], [11.4, 6.4], [2.4, 9.6], [5.8, 9.4],
    [13.6, 4.6], [16.1, 10.7], [11.2, 13.4], [5.2, 13.5], [14.1, 16.8],
] as const;

export function isFarmBridge(x: number, z: number) {
    return x === 8 && z === 2;
}

export function isWater(x: number, z: number) {
    return (x === 8 && z !== 2) || (x === 7 && z >= 6 && z <= 10);
}

export function isPath(x: number, z: number) {
    return (x === 3 && z >= 4) || (z === 4 && x < 7) || (x === 3 && z > 4 && z <= 8) || (z === 2 && x >= 7 && x <= 10);
}

const blocked = new Set([...TREES, ...BUSHES].map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * FARM_SIZE,
));

export function isWalkable(x: number, z: number) {
    return (
        Number.isInteger(x) && Number.isInteger(z) &&
        x >= 0 && z >= 0 && x < FARM_SIZE && z < FARM_SIZE &&
        (!isWater(x, z) || isFarmBridge(x, z)) && !blocked.has(x + z * FARM_SIZE) &&
        !(x === CROP_TILE[0] && z === CROP_TILE[1]) &&
        !(x < COTTAGE.x + COTTAGE.width && x + 1 > COTTAGE.x &&
          z < COTTAGE.z + COTTAGE.depth && z + 1 > COTTAGE.z)
    );
}

export function isNearCrop(x: number, z: number) {
    return Math.abs(x - CROP_TILE[0]) + Math.abs(z - CROP_TILE[1]) === 1;
}

export const Zone = { Farm: 0, Willowbank: 1, LanternReach: 2, Mistwood: 3 } as const;
export const TRAIL_SIZE = 19;
export const FARM_GATE = [3, FARM_SIZE - 1] as const;
export const TRAIL_GATE = [6, 0] as const;
export const TRAIL_CROSSING = [12, 6] as const;

export const TRAIL_TREES = [
    [0.5, 1.5, 44], [1.3, 2.5, 40], [3.2, 1.7, 45], [4.65, 0.5, 40],
    [8.4, 0.6, 41], [10.65, 1.5, 47], [11.7, 2.0, 36], [0.55, 7.5, 41],
    [1.4, 9.2, 45], [3.6, 11.45, 41], [5.5, 12.4, 43], [8.3, 12.6, 44],
    [10.7, 11.8, 41], [12.4, 9.4, 43], [12.4, 11.65, 47],
    [14.5, 2.2, 46], [16.8, 4.1, 50], [15.6, 8.5, 45], [17.4, 11.2, 48],
    [14.2, 15.1, 47], [16.9, 16.4, 51], [2.4, 15.2, 46], [4.3, 16.9, 44],
    [9.8, 16.2, 49], [11.8, 17.5, 45],
] as const;

export const TRAIL_LANDMARKS = [
    {
        tile: [5, 3] as Tile, name: "The flood marker",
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
    { kind: "tailor", tile: willowParcels.tailor.door, name: "Vale & Hem", keeper: "Ellis Vale", sign: "Tailor",
        welcome: "Try on a coat. A good fit should feel as easy as walking the trail.", roof: "#6b523b", awning: "#8a5c48" },
    { kind: "salon", tile: willowParcels.salon.door, name: "The Copper Comb", keeper: "Vera Ash", sign: "Salon",
        welcome: "Take a seat and try a style. I can work with any length.", roof: "#594b55", awning: "#a07071" },
] as const satisfies readonly { kind: StyleShop; tile: Tile; name: string; keeper: string; sign: string;
    welcome: string; roof: string; awning: string }[];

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
        !isWillowParcel(x, z);
}

export const REACH_SIZE = 21;
export const WILLOW_EXIT = [6, TRAIL_SIZE - 1] as const;
export const REACH_ENTRY = [8, 0] as const;

export const REACH_TREES = [
    [1.4, 1.3, 45], [3.5, 2.5, 42], [6.3, 1.1, 38], [10.4, 2.7, 44],
    [13.5, 2.4, 45], [15.0, 3.1, 43], [1.5, 7.4, 48], [3.1, 10.6, 44],
    [6.5, 12.3, 37], [9.4, 13.3, 41], [11.6, 15.7, 44], [14.6, 14.8, 42],
    [15.9, 8.6, 40], [14.2, 6.1, 48], [2.6, 14.6, 47],
    [2.5, 17.2, 51], [4.6, 18.4, 45], [12.4, 17.1, 41], [16.9, 16.2, 48],
    [18.4, 2.6, 49], [19.7, 5.3, 46], [17.6, 7.4, 45], [18.4, 13.4, 52], [19.2, 19.5, 48],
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
    return x === 8 || z === 17 && x >= 8 && x <= 17 || x === 17 && z >= 10 && z <= 17 || z === 5 && x >= 4 && x <= 8 || z === 10 && x >= 8 && x <= 14;
}

const reachBlocked = new Set(REACH_TREES.map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * REACH_SIZE,
));

export function isReachWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < REACH_SIZE && z < REACH_SIZE &&
        (!isReachWater(x, z) || isReachBridge(x, z)) && !reachBlocked.has(x + z * REACH_SIZE);
}

export const MISTWOOD_SIZE = 21;
export const REACH_EXIT = [8, REACH_SIZE - 1] as const;
export const MISTWOOD_ENTRY = [7, 0] as const;

export const MISTWOOD_TREES = [
    [1.4, 1.8, 46], [3.6, 2.2, 44], [11.4, 1.9, 48], [13.2, 3.4, 42],
    [1.8, 9.5, 50], [3.2, 12.2, 44], [12.1, 10.6, 46], [13.4, 12.8, 42],
    [3.2, 17.4, 49], [6.6, 15.8, 41], [8.4, 19.3, 52], [12.6, 18.1, 49],
    [16.4, 17.2, 48], [19.3, 16.7, 48], [17.2, 10.4, 51], [19.2, 5.4, 50],
] as const;

export const MISTWOOD_LANDMARKS = [
    { tile: [4, 7] as Tile, name: "The mossy sundial", detail: "A brass dial marks the market hours for travelers from the southern ridge." },
    { tile: [10, 9] as Tile, name: "Mistwood market well", detail: "Coins and wishes glint in the spring below the lantern stalls." },
] as const;

export function isMistwoodWater(x: number, z: number) {
    return (x === 2 && z >= 4 && z <= 7) || (x === 12 && z >= 5 && z <= 8);
}

export function isMistwoodPath(x: number, z: number) {
    return (x === 7 && z <= 16) || (z === 7 && x >= 4 && x <= 10) ||
        (z === 16 && x >= 7 && x <= 17) || (x === 17 && z >= 12 && z <= 16);
}

const mistwoodBlocked = new Set(MISTWOOD_TREES.map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * MISTWOOD_SIZE,
));

export function isMistwoodWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < MISTWOOD_SIZE && z < MISTWOOD_SIZE &&
        !isMistwoodWater(x, z) && !mistwoodBlocked.has(x + z * MISTWOOD_SIZE);
}

export const RIVER_DYE_TERRACES = {
    name: "River-dye terraces", tile: [17, 17] as Tile, zone: Zone.LanternReach,
    detail: "Old dye beds still hold river-blue pigment. The Willowbank tailor can use this.",
} as const;

export const regionLandmarks = [
    ...TRAIL_LANDMARKS.map((landmark) => ({ ...landmark, zone: Zone.Willowbank })),
    ...REACH_LANDMARKS.map((landmark) => ({ ...landmark, zone: Zone.LanternReach })),
    ...MISTWOOD_LANDMARKS.map((landmark) => ({ ...landmark, zone: Zone.Mistwood })),
    RIVER_DYE_TERRACES,
    { name: "Juniper ridge cairn", tile: [17, 13] as Tile, zone: Zone.Mistwood,
        detail: "A path below the junipers winds back toward the home orchard." },
];

export function landmarkNear(zone: number, x: number, z: number, discovered: number) {
    return regionLandmarks.findIndex((landmark, index) =>
        landmark.zone === zone && !(discovered & (1 << index)) &&
        Math.abs(x - landmark.tile[0]) + Math.abs(z - landmark.tile[1]) <= 1,
    );
}

export const GARDEN_PLOTS: readonly Tile[] = [
    [4, 5], [5, 5], [4, 6], [5, 6], [6, 6],
];

export const SEEDS = [
    { name: "Sunwheat", color: "#e5b84b", tip: "#fff0a8", crowns: 15 },
    { name: "Moonberry", color: "#686ea8", tip: "#b9c3f5", crowns: 25 },
    { name: "Tea Leaf", color: "#4e8a5c", tip: "#a9db9a", crowns: 30 },
    { name: "Lantern Pumpkin", color: "#d6723a", tip: "#ffd384", crowns: 45 },
] as const;

export const FORAGE_SPOTS = [
    { zone: Zone.Farm, tile: [1, 4] as Tile, name: "Wild Chanterelle", crowns: 12 },
    { zone: Zone.Farm, tile: [5, 7] as Tile, name: "Sweet Clover", crowns: 10 },
    { zone: Zone.Farm, tile: [10, 4] as Tile, name: "Orchard Honeyapple", crowns: 16 },
    { zone: Zone.Farm, tile: [11, 9] as Tile, name: "Meadow Thyme", crowns: 14 },
    { zone: Zone.Willowbank, tile: [2, 6] as Tile, name: "River Mint", crowns: 15 },
    { zone: Zone.Willowbank, tile: [9, 3] as Tile, name: "Dewdrop Berry", crowns: 18 },
    { zone: Zone.LanternReach, tile: [3, 7] as Tile, name: "Glowcap Mushroom", crowns: 25 },
    { zone: Zone.LanternReach, tile: [14, 12] as Tile, name: "Creek Pearl", crowns: 30 },
    { zone: Zone.Mistwood, tile: [5, 4] as Tile, name: "Starlight Truffle", crowns: 35 },
    { zone: Zone.Mistwood, tile: [10, 6] as Tile, name: "Mistwood Blossom", crowns: 28 },
    { zone: Zone.LanternReach, tile: [17, 16] as Tile, name: "Dyer’s Woad", crowns: 32 },
    { zone: Zone.LanternReach, tile: [9, 17] as Tile, name: "Raincap", crowns: 36, rainOnly: true },
    { zone: Zone.Mistwood, tile: [17, 16] as Tile, name: "Juniper Berries", crowns: 30 },
    { zone: Zone.Farm, tile: [15, 4] as Tile, name: "Wild Rosemary", crowns: 18 },
    { zone: Zone.Farm, tile: [14, 15] as Tile, name: "Orchard Pear", crowns: 20 },
    { zone: Zone.Willowbank, tile: [15, 14] as Tile, name: "Creek Fern", crowns: 22 },
] as const;

export const DECOR_ITEMS = [
    { name: "Warm Lantern", price: 30 },
    { name: "Garden Bench", price: 45 },
    { name: "Flower Planter", price: 25 },
    { name: "Stone Arch", price: 60 },
] as const;

export const FISH_CATCHES = [
    { name: "Creek Minnow", crowns: 12 },
    { name: "Silver Dace", crowns: 20 },
    { name: "Golden Loach", crowns: 35 },
] as const;

export const TOWN_BUILDINGS = [
    { id: "bistro", name: "Bistro & Tea House", price: 80, zone: Zone.Willowbank, tile: willowParcels.bistro.tile,
        perk: "Unlocks tea hangouts & +10 bond on gifts." },
    { id: "atelier", name: "Grand Atelier", price: 100, zone: Zone.Willowbank, tile: willowParcels.atelier.tile,
        perk: "Unlocks +25c bonus on village deliveries." },
    { id: "greenhouse", name: "Botanical Greenhouse", price: 120, zone: Zone.Farm, tile: [10, 5] as Tile,
        perk: "Double crop yields (+2) on all garden plots." },
    { id: "pavilion", name: "Battle Pavilion", price: 140, zone: Zone.Mistwood, tile: [9, 4] as Tile,
        perk: "Unlocks Moss Court and increases arena win rewards." },
] as const;

export const VALLEY_NPCS = [
    { id: 0, name: "Iona", role: "Valley Steward",
        secretLine: "Stay a little longer by the lantern light—the valley feels warmer whenever you're around." },
    { id: 1, name: "Ellis Vale", role: "Master Tailor",
        secretLine: "I tailored this velvet lining thinking of you. Come by after dusk and let's share a quiet cup of tea." },
    { id: 2, name: "Vera Ash", role: "Salon Stylist",
        secretLine: "Everyone in Willowbank notices how you brighten the square—truthfully, I look forward to your visits most." },
    { id: 3, name: "Co-op Partner", role: "Fellow Traveler",
        secretLine: "Side by side across every trail—there's no one else I'd rather build this homestead with." },
] as const;

export const RECIPES = [
    { name: "Moonberry Tart", effect: "+20 Steward XP or +45c at Bistro" },
    { name: "Herb & Fish Chowder", effect: "+20 Companion XP to active partner" },
    { name: "Starlight Tea", effect: "+15 Bond with Partner & +20 Rank XP" },
] as const;

export function gardenPlotNear(x: number, z: number) {
    return GARDEN_PLOTS.findIndex(([px, pz]) => Math.abs(x - px) + Math.abs(z - pz) <= 1);
}

export function forageNear(zone: number, x: number, z: number, collected: number, raining = false) {
    return FORAGE_SPOTS.findIndex((spot, index) =>
        spot.zone === zone && !(collected & (1 << index)) && (raining || !("rainOnly" in spot)) &&
        Math.abs(x - spot.tile[0]) + Math.abs(z - spot.tile[1]) <= 1,
    );
}

export function isNearWater(zone: number, x: number, z: number) {
    const check = zone === Zone.Farm ? isWater
        : zone === Zone.Willowbank ? isTrailWater
        : zone === Zone.LanternReach ? isReachWater
        : isMistwoodWater;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => check(x + dx!, z + dz!));
}
