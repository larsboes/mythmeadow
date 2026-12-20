import type { StyleShop } from "./characters";
import type { GladeFeature } from "./meadow-gen";
import { regions } from "./regions";
import { willowParcels } from "./willowbank";
import { TICKS_PER_SECOND } from "./valley-events";
import { Zone } from "./zone";
import { COAST_BEACON, COAST_SAMPHIRE } from "./regions/coast";
import { CROP_TILE, homeFarm } from "./regions/home-farm";
import { SHELLBANK_FORAGE } from "./regions/shellbank";

export type Tile = readonly [x: number, z: number];

export { Zone };
export { regions };
export { COTTAGE, CROP_TILE, FARM_GATE, FARM_SIZE, homeFarm, SPAWN_TILES } from "./regions/home-farm";
export { TRAIL_CROSSING, TRAIL_GATE, WILLOW_EXIT, willowbank } from "./regions/willowbank";
export { lanternReach, REACH_ENTRY, REACH_EXIT } from "./regions/lantern-reach";
export { MISTWOOD_ENTRY, mistwood } from "./regions/mistwood";
export {
    briarwoodVale, cloverHollow, frostpeakPass, highlandPines, orchardUplands, suncrestRidge, whisperingFen,
} from "./regions";

export function isNearCrop(x: number, z: number) {
    return Math.abs(x - CROP_TILE[0]) + Math.abs(z - CROP_TILE[1]) === 1;
}

const TRAIL_LANDMARKS = [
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

const REACH_LANDMARKS = [
    { tile: [4, 5] as Tile, name: "The lantern cairn", detail: "Hollow lanterns mark a route used by the valley's old night ferries." },
    { tile: [13, 11] as Tile, name: "The shuttered shrine", detail: "A carved creek map continues beyond the shrine. One channel ends at the farm." },
] as const;

const MISTWOOD_LANDMARKS = [
    { tile: [4, 7] as Tile, name: "The mossy sundial", detail: "A brass dial marks the market hours for travelers from the southern ridge." },
    { tile: [10, 9] as Tile, name: "Mistwood market well", detail: "Coins and wishes glint in the spring below the lantern stalls." },
] as const;

export function meadowFeatures(zone: number): readonly GladeFeature[] {
    return regions[zone]?.features ?? [];
}

export type NatureKind = "wood" | "seeds";

const beside = (x: number, z: number, tx: number, tz: number) => Math.abs(x - Math.floor(tx)) + Math.abs(z - Math.floor(tz)) <= 1;

/** Detects adjacent fallen wood/stumps or wild seed plants. Trees are chopped, see `treeNear`. */
export function natureNear(zone: number, x: number, z: number): NatureKind | undefined {
    const features = meadowFeatures(zone);
    if (features.some((f) => (f.kind === "log" || f.kind === "stump") && beside(x, z, ...f.tile))) return "wood";
    if (regions[zone]!.bushes.some(([bx, bz]) => beside(x, z, bx, bz)) ||
        features.some((f) => (f.kind === "fern" || f.kind === "wildflowers") && beside(x, z, ...f.tile))) return "seeds";
    return undefined;
}

/** Index in `region.trees` of a standing tree beside this tile, or -1. `felled` lists indexes already down. */
export function treeNear(zone: number, x: number, z: number, felled?: ReadonlySet<number>) {
    return (regions[zone]?.trees ?? []).findIndex(([tx, tz], index) => !felled?.has(index) && beside(x, z, tx, tz));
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
    { name: "Driftwood beacon", tile: COAST_BEACON, zone: Zone.Coast,
        detail: "A cairn of sea-bleached timber still holds the ash of the last signal fire." },
];

/** Closest landmark in the district, with registry order breaking distance ties. */
export function nearestLandmark(zone: number, [x, z]: Tile) {
    let nearest: number | undefined;
    let distance = Infinity;
    regionLandmarks.forEach((landmark, index) => {
        if (landmark.zone !== zone) return;
        const gap = Math.hypot(x - landmark.tile[0], z - landmark.tile[1]);
        if (gap < distance) {
            nearest = index;
            distance = gap;
        }
    });
    if (nearest !== undefined) return { index: nearest, name: regionLandmarks[nearest]!.name };
}

export function landmarkNear(zone: number, x: number, z: number, discovered: number) {
    return regionLandmarks.findIndex((landmark, index) =>
        landmark.zone === zone && !(discovered & (1 << index)) &&
        Math.abs(x - landmark.tile[0]) + Math.abs(z - landmark.tile[1]) <= 1,
    );
}

export const GARDEN_PLOTS: readonly Tile[] = [
    [4, 5], [5, 5], [4, 6], [5, 6], [6, 6],
];

const starbloom = { name: "Starbloom", color: "#ad8be0", tip: "#fff1bb", crowns: 45 } as const;

/** Seed IDs are stored in garden plots; append new entries without moving the old ones. */
export const SEEDS = [
    { name: "Sunwheat", color: "#e5b84b", tip: "#fff0a8", crowns: 15 },
    { name: "Moonberry", color: "#686ea8", tip: "#b9c3f5", crowns: 25 },
    { name: "Tea Leaf", color: "#4e8a5c", tip: "#a9db9a", crowns: 30 },
    { name: "Lantern Pumpkin", color: "#d6723a", tip: "#ffd384", crowns: 45 },
    starbloom,
] as const;
export const STARBLOOM_SEED = SEEDS.indexOf(starbloom);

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
    { zone: Zone.Coast, tile: COAST_SAMPHIRE, name: "Rock Samphire", crowns: 34 },
    // Behind ability gates: a Bramblefox opens the briar, Reedwake wades the ford, Cindernewt melts frost, Glowmoth lights mist.
    { zone: Zone.BriarwoodVale, tile: [21, 4] as Tile, name: "Wild Rose Hips", crowns: 40, gate: "briar" },
    { zone: Zone.WhisperingFen, tile: [14, 15] as Tile, name: "Water Mint", crowns: 38, gate: "reed" },
    { zone: Zone.FrostpeakPass, tile: [20, 2] as Tile, name: "Glacier Crystal", crowns: 44, gate: "ember" },
    { zone: Zone.Mistwood, tile: [23, 21] as Tile, name: "Moonveil Orchid", crowns: 42, gate: "light" },
    { zone: Zone.Shellbank, tile: SHELLBANK_FORAGE, name: "Pearl Oyster", crowns: 45, gate: "wake" },
] as const;

/** Saved by index. Append new furnishings without moving existing ones. */
export const DECOR_ITEMS = [
    { name: "Warm Lantern", price: 30 },
    { name: "Garden Bench", price: 45, seat: true },
    { name: "Flower Planter", price: 25 },
    { name: "Stone Arch", price: 60 },
] as const;

// One byte per coordinate keeps the format independent of farm growth. The one-based
// item starts at bit 16, above every legacy word (below 1000). Zero stays empty.
const decorRadix = 256;
const legacyDecorCount = 4; // Later additions must not make old overflow words visible.

/** Pack a furnishing at the avatar's Home Farm tile, or reject an invalid placement. */
export function encodeDecor(kind: number, x: number, z: number) {
    if (!DECOR_ITEMS[kind] || !homeFarm.terrain.inside(x, z)) return;
    return ((kind + 1) * decorRadix + x) * decorRadix + z;
}

/** Read a homestead slot. Empty or unknown pieces have no prop or marker. */
export function decodeDecor(word: number) {
    if (!Number.isInteger(word) || word <= 0) return;
    // Keep the old decimal reading, even when coordinates carried into another digit.
    // Multiple placements wrote the same word, so the original tile is lost.
    const legacy = word < decorRadix ** 2;
    const radix = legacy ? 10 : decorRadix;
    const kind = Math.floor(word / (radix ** 2)) - 1;
    if (legacy && kind >= legacyDecorCount) return;
    const item = DECOR_ITEMS[kind];
    const tile: Tile = [Math.floor(word / radix) % radix, word % radix];
    if (!item || !homeFarm.terrain.inside(...tile)) return;
    return { kind, name: item.name, tile };
}

export const SHOWCASE_TICKS = TICKS_PER_SECOND * 60 * 10;

/** A slot can be reused between selection and confirmation. Never mark its replacement by mistake. */
export function markDecor(slot: number, current: number, selected: number, appearance: number, tick: number) {
    if (current !== selected || !decodeDecor(current)) return;
    return { slot, appearance, until: tick + SHOWCASE_TICKS };
}

export const FISH_CATCHES = [
    { name: "Creek Minnow", crowns: 12 },
    { name: "Silver Dace", crowns: 20 },
    { name: "Golden Loach", crowns: 35 },
] as const;

export const TOWN_BUILDINGS = [
    { id: "bistro", name: "Bistro & Tea House", price: 80, wood: 0, zone: Zone.Willowbank, tile: willowParcels.bistro.tile,
        perk: "Unlocks tea hangouts & +10 bond on gifts." },
    { id: "atelier", name: "Grand Atelier", price: 100, wood: 0, zone: Zone.Willowbank, tile: willowParcels.atelier.tile,
        perk: "Unlocks +25c bonus on village deliveries." },
    { id: "greenhouse", name: "Botanical Greenhouse", price: 120, wood: 0, zone: Zone.Farm, tile: [10, 5] as Tile,
        perk: "Double crop yields (+2) on all garden plots." },
    { id: "pavilion", name: "Battle Pavilion", price: 140, wood: 0, zone: Zone.Mistwood, tile: [9, 4] as Tile,
        perk: "Unlocks Moss Court and increases arena win rewards." },
    // A villager move-in: a guest proposes it and the farm owner confirms and pays.
    { id: "cottage", name: "Meadow Cottage", price: 90, wood: 6, zone: Zone.Willowbank, tile: willowParcels.cottage.tile, moveIn: "Nessa",
        perk: "Invites Nessa to Willowbank's east meadow & grants +1 bonus wood from trees." },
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
    const region = regions[zone];
    if (!region) return false;
    const pondAt = (px: number, pz: number) =>
        meadowFeatures(zone).some((f) => f.kind === "pond" && f.tile[0] === px && f.tile[1] === pz);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) =>
        region.terrain.is(x + dx!, z + dz!, "water") || pondAt(x + dx!, z + dz!));
}
