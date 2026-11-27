import {
    isMistwoodPath, isMistwoodWater, isReachBridge, isReachPath, isReachWater,
    isTrailBridge, isTrailPath, isTrailWater, MISTWOOD_SIZE, MISTWOOD_TREES,
    REACH_SIZE, REACH_TREES, TRAIL_SIZE, TRAIL_TREES, Zone,
} from "../../../domain/map";
import type { FoliageKind } from "./foliage";

type TileRule = (x: number, z: number) => boolean;
type Wash = readonly [x: number, z: number, radius: number, color: string];

/** These palettes and placement hints affect art only; tile rules come from the valley map. */
export type DistrictTheme = {
    size: number;
    path: TileRule;
    water: TileRule;
    bridge: TileRule;
    trees: readonly (readonly [number, number, number])[];
    crowns: readonly FoliageKind[];
    grass: readonly [string, string, string];
    washes: readonly Wash[];
    track: readonly [string, string, string, string];
    bank: readonly [string, string, string, string];
    waterColors: readonly [string, string, string];
    flowers: readonly [string, string, string];
    seed: number;
    paving?: boolean;
};

const themes: Partial<Record<number, DistrictTheme>> = {
    [Zone.Willowbank]: {
        size: TRAIL_SIZE, path: isTrailPath, water: isTrailWater, bridge: isTrailBridge,
        trees: TRAIL_TREES, crowns: ["willow", "oak", "willow", "birch", "oak"],
        grass: ["#abb580", "#819e69", "#607f60"],
        washes: [[6, 2, 130, "#e2cc8a"], [5, 6, 92, "#c4b982"], [9, 8, 155, "#4d866a"],
            [2, 9, 140, "#426b58"], [15, 14, 146, "#8b9d63"], [5, 18, 100, "#d1be82"]],
        track: ["#909963", "#a6a170", "#d0b98a", "#ebe0ae"],
        bank: ["#78915c", "#7b7656", "#b2a27b", "#b6ce9f"],
        waterColors: ["#2c696b", "#478e86", "#8ebda2"],
        flowers: ["#f3dfad", "#e8b182", "#c4c1da"], seed: 1053,
    },
    [Zone.LanternReach]: {
        size: REACH_SIZE, path: isReachPath, water: isReachWater, bridge: isReachBridge,
        trees: REACH_TREES, crowns: ["birch", "copper", "pine", "copper", "pine"],
        grass: ["#b1b07a", "#929969", "#686e55"],
        washes: [[8, 1, 125, "#dbc48b"], [5, 8, 164, "#618471"], [11, 6, 151, "#c3b37c"],
            [12, 11, 130, "#4f6c61"], [17, 17, 145, "#d7ab75"], [6, 16, 130, "#70755b"]],
        track: ["#a49a68", "#a18c68", "#cdb48d", "#ede0b9"],
        bank: ["#848e5b", "#7f715e", "#a99d84", "#a8c0b3"],
        waterColors: ["#355d69", "#4a8390", "#8cb2b5"],
        flowers: ["#e6d89d", "#d49d7d", "#98bdab"], seed: 7067, paving: true,
    },
    [Zone.Mistwood]: {
        size: MISTWOOD_SIZE, path: isMistwoodPath, water: isMistwoodWater, bridge: () => false,
        trees: MISTWOOD_TREES, crowns: ["pine", "willow", "pine", "birch", "willow"],
        grass: ["#9da785", "#728b70", "#536f62"],
        washes: [[7, 1, 113, "#bfc28e"], [7, 7, 136, "#c5b481"], [12, 6, 124, "#536d7e"],
            [5, 12, 138, "#496f62"], [10, 15, 140, "#8a9c76"], [17, 15, 151, "#c1a16d"]],
        track: ["#7e8f6a", "#89856c", "#b2a992", "#ddd3b4"],
        bank: ["#6f8e76", "#656f64", "#9b9f87", "#a3c1aa"],
        waterColors: ["#345a65", "#537e85", "#88a8a2"],
        flowers: ["#dcd7a8", "#c89191", "#b5bfd4"], seed: 8139, paving: true,
    },
};

export function districtTheme(zone: number) {
    return themes[zone]!;
}
