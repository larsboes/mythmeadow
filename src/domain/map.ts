import type { StyleShop } from "./characters";
import { generateMeadowFoliage, type GladeFeature, type TreeSpec } from "./meadow-gen";
import {
    briarwoodVale, cloverHollow, frostpeakPass, highlandPines, orchardUplands,
    OUTER_SIZE, suncrestRidge, whisperingFen,
} from "./outer-regions";
import { isWillowCourt, isWillowParcel, willowParcels } from "./willowbank";

export const FARM_SIZE = 24;

export type Tile = readonly [x: number, z: number];

export const CROP_TILE = [6, 5] as const;
export const SPAWN_TILES = [[3, 4], [4, 4], [3, 5], [2, 4]] as const;
export const COTTAGE = { x: 2, z: 1.35, width: 1.7, depth: 1.6 };
export const FARM_GATE = [3, FARM_SIZE - 1] as const;

export function isFarmBridge(x: number, z: number) {
    return x === 8 && z === 2;
}

export function isWater(x: number, z: number) {
    return (x === 8 && z !== 2) || (x === 7 && z >= 6 && z <= 10);
}

export function isPath(x: number, z: number) {
    return (x === 3 && z >= 4) || (z === 4 && x < 7) || (x === 3 && z > 4 && z <= 8) ||
        (z === 2 && x >= 7) || (x === 10 && z <= 2);
}

function insideCottage(x: number, z: number, pad = 0) {
    return x < COTTAGE.x + COTTAGE.width + pad && x + 1 > COTTAGE.x - pad &&
        z < COTTAGE.z + COTTAGE.depth + pad && z + 1 > COTTAGE.z - pad;
}

const farmMeadow = generateMeadowFoliage({
    seed: 0xfab1e01,
    size: FARM_SIZE,
    arrival: SPAWN_TILES[0],
    targets: [FARM_GATE, [6, 6], [12, 9], [10, 5], [1, 4], [5, 7], [10, 4], [11, 9], [15, 4], [14, 15]],
    isPath: (x, z) => isPath(x, z) || isFarmBridge(x, z),
    isWater: (x, z) => isWater(x, z) && !isFarmBridge(x, z),
    isBlocked: (x, z) => (x === CROP_TILE[0] && z === CROP_TILE[1]) || insideCottage(x, z, 1),
    reserved: [
        ...SPAWN_TILES, FARM_GATE, [FARM_GATE[0] - 1, FARM_GATE[1]], [9, 2], [12, 9],
        [0, 4], [FARM_SIZE - 1, 2], [10, 0], [10, 1],
        CROP_TILE, [4, 5], [5, 5], [4, 6], [5, 6], [6, 6], [10, 5],
        [3, 3], [7, 3], [5, 2], [4, 7], [7, 4], [7, 5], [8, 2],
        [1, 4], [5, 7], [10, 4], [11, 9], [15, 4], [14, 15],
    ],
    treeTarget: 32,
    bushTarget: 16,
    featureTarget: 10,
    hillTarget: 4,
});

export const TREES: readonly TreeSpec[] = farmMeadow.trees;
export const BUSHES: readonly Tile[] = farmMeadow.bushes;

const blocked = new Set([...TREES, ...BUSHES, ...farmMeadow.solidFeatures].map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * FARM_SIZE,
));

export function isWalkable(x: number, z: number) {
    return (
        Number.isInteger(x) && Number.isInteger(z) &&
        x >= 0 && z >= 0 && x < FARM_SIZE && z < FARM_SIZE &&
        (!isWater(x, z) || isFarmBridge(x, z)) && !blocked.has(x + z * FARM_SIZE) &&
        !(x === CROP_TILE[0] && z === CROP_TILE[1]) &&
        !insideCottage(x, z)
    );
}

export function isNearCrop(x: number, z: number) {
    return Math.abs(x - CROP_TILE[0]) + Math.abs(z - CROP_TILE[1]) === 1;
}

export const Zone = {
    Farm: 0, Willowbank: 1, LanternReach: 2, Mistwood: 3,
    OrchardUplands: 4, CloverHollow: 5, HighlandPines: 6,
    SuncrestRidge: 7, WhisperingFen: 8, BriarwoodVale: 9, FrostpeakPass: 10,
} as const;
export const TRAIL_SIZE = 24;
export const TRAIL_GATE = [6, 0] as const;
export const TRAIL_CROSSING = [12, 6] as const;

export function isTrailBridge(x: number, z: number) {
    return z === 6 && x >= 6 && x <= 12;
}

export function isTrailWater(x: number, z: number) {
    return x === 7 || (z >= 8 && x >= 8 && x <= 9);
}

export function isTrailPath(x: number, z: number) {
    return x === 6 || (z === 4 && x >= 3 && x <= 6) ||
        (z === 6 && x >= 7) || (x === 10 && z >= 6 && z <= 8) || (z === 11 && x <= 6);
}

export const WILLOW_EXIT = [6, TRAIL_SIZE - 1] as const;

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

const trailMeadow = generateMeadowFoliage({
    seed: 0x74a1102,
    size: TRAIL_SIZE,
    arrival: TRAIL_GATE,
    targets: [
        WILLOW_EXIT, TRAIL_CROSSING, [0, 11], willowParcels.tailor.door, willowParcels.salon.door,
        [5, 3], [10, 8], [6, 10], [5, 2], [10, 9], [11, 14], [18, 6],
        [2, 6], [9, 3], [15, 14],
    ],
    isPath: (x, z) => isTrailPath(x, z) || isTrailBridge(x, z),
    isWater: (x, z) => isTrailWater(x, z) && !isTrailBridge(x, z),
    isBlocked: (x, z) => isWillowParcel(x, z) || isWillowCourt(x, z),
    reserved: [
        TRAIL_GATE, WILLOW_EXIT, TRAIL_CROSSING, [0, 11], [5, 3], [10, 8], [6, 10],
        [5, 2], [10, 9], [11, 14], [18, 6], [2, 6], [9, 3], [15, 14],
        willowParcels.tailor.door, willowParcels.salon.door, willowParcels.bistro.door, willowParcels.atelier.door,
    ],
    treeTarget: 28,
    featureTarget: 8,
    hillTarget: 4,
});

export const TRAIL_TREES: readonly TreeSpec[] = trailMeadow.trees;

const trailBlocked = new Set([...TRAIL_TREES, ...trailMeadow.solidFeatures].map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * TRAIL_SIZE,
));

export function isTrailWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < TRAIL_SIZE && z < TRAIL_SIZE &&
        (!isTrailWater(x, z) || isTrailBridge(x, z)) &&
        !trailBlocked.has(x + z * TRAIL_SIZE) &&
        !isWillowParcel(x, z);
}

export const REACH_SIZE = 26;
export const REACH_ENTRY = [8, 0] as const;

export const REACH_EXIT = [8, REACH_SIZE - 1] as const;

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

const reachMeadow = generateMeadowFoliage({
    seed: 0x3ea6c03,
    size: REACH_SIZE,
    arrival: REACH_ENTRY,
    targets: [
        REACH_EXIT, [4, 5], [13, 11], [17, 17], [6, 3], [14, 11], [14, 15], [10, 14],
        [3, 7], [14, 12], [17, 16], [9, 17],
    ],
    isPath: (x, z) => isReachPath(x, z) || isReachBridge(x, z),
    isWater: (x, z) => isReachWater(x, z) && !isReachBridge(x, z),
    reserved: [
        REACH_ENTRY, REACH_EXIT, [4, 5], [13, 11], [17, 17], [6, 3], [14, 11],
        [14, 15], [10, 14], [3, 7], [14, 12], [17, 16], [9, 17],
    ],
    treeTarget: 30,
    featureTarget: 8,
    hillTarget: 4,
});

export const REACH_TREES: readonly TreeSpec[] = reachMeadow.trees;

const reachBlocked = new Set([...REACH_TREES, ...reachMeadow.solidFeatures].map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * REACH_SIZE,
));

export function isReachWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < REACH_SIZE && z < REACH_SIZE &&
        (!isReachWater(x, z) || isReachBridge(x, z)) && !reachBlocked.has(x + z * REACH_SIZE);
}

export const MISTWOOD_SIZE = 28;
export const MISTWOOD_ENTRY = [7, 0] as const;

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

const mistwoodMeadow = generateMeadowFoliage({
    seed: 0x5157004,
    size: MISTWOOD_SIZE,
    arrival: MISTWOOD_ENTRY,
    targets: [
        [4, 7], [10, 9], [17, 13], [14, 12], [9, 4], [12, 12], [4, 4], [11, 10],
        [2, 10], [2, 4], [5, 4], [10, 6], [17, 16],
    ],
    isPath: isMistwoodPath,
    isWater: isMistwoodWater,
    reserved: [
        MISTWOOD_ENTRY, [4, 7], [10, 9], [17, 13], [14, 12], [9, 4], [12, 12],
        [4, 4], [11, 10], [2, 10], [2, 4], [5, 4], [10, 6], [17, 16],
    ],
    treeTarget: 30,
    featureTarget: 10,
    hillTarget: 5,
});

export const MISTWOOD_TREES: readonly TreeSpec[] = mistwoodMeadow.trees;

const mistwoodBlocked = new Set([...MISTWOOD_TREES, ...mistwoodMeadow.solidFeatures].map(([x, z]) =>
    Math.floor(x) + Math.floor(z) * MISTWOOD_SIZE,
));

export function isMistwoodWalkable(x: number, z: number) {
    return x >= 0 && z >= 0 && x < MISTWOOD_SIZE && z < MISTWOOD_SIZE &&
        !isMistwoodWater(x, z) && !mistwoodBlocked.has(x + z * MISTWOOD_SIZE);
}

export const UPLAND_SIZE = OUTER_SIZE;
export const UPLAND_ENTRY = orchardUplands.entry;
export const CLOVER_SIZE = OUTER_SIZE;
export const CLOVER_ENTRY = cloverHollow.entry;
export const HIGHLAND_SIZE = OUTER_SIZE;
export const HIGHLAND_ENTRY = highlandPines.entry;
export { briarwoodVale, cloverHollow, frostpeakPass, highlandPines, orchardUplands, OUTER_SIZE, suncrestRidge, whisperingFen };

const waterfalls: Partial<Record<number, Tile>> = {
    [Zone.LanternReach]: [11, 6],
    [Zone.OrchardUplands]: [17, 13],
    [Zone.HighlandPines]: [15, 5],
    [Zone.SuncrestRidge]: [6, 10],
    [Zone.FrostpeakPass]: [15, 11],
};

const districtFeatures: readonly (readonly GladeFeature[])[] = [
    farmMeadow.features, trailMeadow.features, reachMeadow.features, mistwoodMeadow.features,
    orchardUplands.features, cloverHollow.features, highlandPines.features,
    suncrestRidge.features, whisperingFen.features, briarwoodVale.features, frostpeakPass.features,
].map((list, zone) => {
    const fall = waterfalls[zone];
    return fall ? [...list, { kind: "waterfall", tile: fall, variant: 0 }] : list;
});

export function meadowFeatures(zone: number): readonly GladeFeature[] {
    return districtFeatures[zone] ?? [];
}

const zoneTrees: readonly (readonly TreeSpec[])[] = [
    TREES, TRAIL_TREES, REACH_TREES, MISTWOOD_TREES,
    orchardUplands.trees, cloverHollow.trees, highlandPines.trees,
    suncrestRidge.trees, whisperingFen.trees, briarwoodVale.trees, frostpeakPass.trees,
];

export type NatureKind = "tree" | "wood" | "seeds";

/** Detects adjacent interactive trees, fallen wood/stumps, or wild seed plants. */
export function natureNear(zone: number, x: number, z: number): NatureKind | undefined {
    const adjacent = (tx: number, tz: number) => Math.abs(x - Math.floor(tx)) + Math.abs(z - Math.floor(tz)) <= 1;
    const features = meadowFeatures(zone);
    if (features.some((f) => (f.kind === "log" || f.kind === "stump") && adjacent(...f.tile))) return "wood";
    if ((zone === Zone.Farm && BUSHES.some(([bx, bz]) => adjacent(bx, bz))) ||
        features.some((f) => (f.kind === "fern" || f.kind === "wildflowers") && adjacent(...f.tile))) return "seeds";
    if ((zoneTrees[zone] ?? []).some(([tx, tz]) => adjacent(tx, tz))) return "tree";
    return undefined;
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
    { name: "Sun-warmed cider press", tile: [19, 6] as Tile, zone: Zone.OrchardUplands,
        detail: "An old cedar press overlooks the eastern orchard glades." },
    { name: "Four-leaf hollow stone", tile: [6, 18] as Tile, zone: Zone.CloverHollow,
        detail: "Clover rings a quiet moss stone beside the western brook." },
    { name: "Highland wind chime", tile: [4, 8] as Tile, zone: Zone.HighlandPines,
        detail: "Copper chimes ring softly in the northern pine breeze." },
    { name: "Suncrest cairn", tile: [7, 6] as Tile, zone: Zone.SuncrestRidge,
        detail: "Stacked river stones mark the high pass linking Highland Pines and the Uplands." },
    { name: "Whispering boardwalk", tile: [18, 6] as Tile, zone: Zone.WhisperingFen,
        detail: "Moss-lined planks wind past the eastern reed beds." },
    { name: "Briarwood arch", tile: [5, 10] as Tile, zone: Zone.BriarwoodVale,
        detail: "An overgrown timber arch frames the western road into Willowbank." },
    { name: "Frostpeak overlook", tile: [5, 6] as Tile, zone: Zone.FrostpeakPass,
        detail: "Crisp mountain air sweeps across the northernmost granite ridge." },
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
    { zone: Zone.OrchardUplands, tile: [10, 19] as Tile, name: "Golden Quince", crowns: 24 },
    { zone: Zone.CloverHollow, tile: [4, 14] as Tile, name: "Clover Honey", crowns: 22 },
    { zone: Zone.HighlandPines, tile: [18, 10] as Tile, name: "Pine Needle Tea", crowns: 28 },
    { zone: Zone.SuncrestRidge, tile: [18, 6] as Tile, name: "Suncrest Sage", crowns: 30 },
    { zone: Zone.WhisperingFen, tile: [9, 5] as Tile, name: "Marsh Marigold", crowns: 32 },
    { zone: Zone.BriarwoodVale, tile: [6, 19] as Tile, name: "Briar Blackberry", crowns: 26 },
    { zone: Zone.FrostpeakPass, tile: [17, 6] as Tile, name: "Alpine Gentian", crowns: 38 },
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
        : zone === Zone.Mistwood ? isMistwoodWater
        : zone === Zone.OrchardUplands ? orchardUplands.isWater
        : zone === Zone.CloverHollow ? cloverHollow.isWater
        : zone === Zone.HighlandPines ? highlandPines.isWater
        : zone === Zone.SuncrestRidge ? suncrestRidge.isWater
        : zone === Zone.WhisperingFen ? whisperingFen.isWater
        : zone === Zone.BriarwoodVale ? briarwoodVale.isWater
        : frostpeakPass.isWater;
    const pondAt = (px: number, pz: number) =>
        meadowFeatures(zone).some((f) => f.kind === "pond" && f.tile[0] === px && f.tile[1] === pz);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => check(x + dx!, z + dz!) || pondAt(x + dx!, z + dz!));
}
