import {
    briarwoodVale, cloverHollow, frostpeakPass, highlandPines,
    isMistwoodPath, isMistwoodWater, isReachBridge, isReachPath, isReachWater,
    isTrailBridge, isTrailPath, isTrailWater, MISTWOOD_SIZE, MISTWOOD_TREES,
    orchardUplands, OUTER_SIZE, REACH_SIZE, REACH_TREES, suncrestRidge,
    TRAIL_SIZE, TRAIL_TREES, whisperingFen, Zone,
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
    [Zone.OrchardUplands]: {
        size: OUTER_SIZE, path: orchardUplands.isPath, water: orchardUplands.isWater, bridge: orchardUplands.isBridge,
        trees: orchardUplands.trees, crowns: ["copper", "oak", "flowering", "birch", "oak"],
        grass: ["#b7be80", "#8fa868", "#65835c"],
        washes: [[6, 12, 130, "#dfc788"], [14, 7, 140, "#c8b97e"], [18, 16, 150, "#68916c"], [10, 18, 120, "#a8b272"]],
        track: ["#999c68", "#aba272", "#d2bc8b", "#eee2b4"],
        bank: ["#7e945d", "#847859", "#b7a780", "#b8cfa2"],
        waterColors: ["#326f72", "#4b928b", "#8fc0a7"],
        flowers: ["#f5d79b", "#e8a596", "#d8e0a8"], seed: 4047,
    },
    [Zone.CloverHollow]: {
        size: OUTER_SIZE, path: cloverHollow.isPath, water: cloverHollow.isWater, bridge: cloverHollow.isBridge,
        trees: cloverHollow.trees, crowns: ["willow", "birch", "oak", "flowering", "willow"],
        grass: ["#9fb681", "#789b6a", "#567d62"],
        washes: [[16, 12, 140, "#bfd192"], [8, 8, 130, "#5c8c72"], [7, 17, 145, "#8ca86d"], [14, 17, 120, "#c5c88a"]],
        track: ["#889665", "#9e9c6e", "#c7b88a", "#e6dcb2"],
        bank: ["#718d5d", "#747356", "#a79d7b", "#a9c79b"],
        waterColors: ["#2d6b6e", "#468c88", "#89bba4"],
        flowers: ["#f3e3b4", "#d6b8e0", "#f0b4b8"], seed: 6107,
    },
    [Zone.HighlandPines]: {
        size: OUTER_SIZE, path: highlandPines.isPath, water: highlandPines.isWater, bridge: highlandPines.isBridge,
        trees: highlandPines.trees, crowns: ["pine", "pine", "birch", "pine", "copper"],
        grass: ["#96a57c", "#6f8a6b", "#4f6d5c"],
        washes: [[10, 18, 130, "#b6bc88"], [15, 7, 140, "#4c747a"], [5, 8, 125, "#839a72"], [17, 15, 135, "#a6ad7e"]],
        track: ["#7c8a68", "#89846a", "#b4ab91", "#dcd4b7"],
        bank: ["#6c8a72", "#676b62", "#979c84", "#9ebfb0"],
        waterColors: ["#305966", "#4b7b86", "#87aba7"],
        flowers: ["#dce0be", "#e0b892", "#9fc4b6"], seed: 8164,
    },
    [Zone.SuncrestRidge]: {
        size: OUTER_SIZE, path: suncrestRidge.isPath, water: suncrestRidge.isWater, bridge: suncrestRidge.isBridge,
        trees: suncrestRidge.trees, crowns: ["pine", "copper", "oak", "birch", "pine"],
        grass: ["#b7bc82", "#8ba169", "#607d5d"],
        washes: [[14, 18, 140, "#d8c488"], [6, 11, 130, "#5c8882"], [10, 6, 130, "#c8b97e"]],
        track: ["#959867", "#a59b6f", "#cdb98b", "#ebe0b4"],
        bank: ["#788e5e", "#7c7358", "#ae9f7a", "#b0c89e"],
        waterColors: ["#336b75", "#4c8b8e", "#8ebcb2"],
        flowers: ["#f2d89d", "#e3a698", "#d6deb0"], seed: 5047,
    },
    [Zone.WhisperingFen]: {
        size: OUTER_SIZE, path: whisperingFen.isPath, water: whisperingFen.isWater, bridge: whisperingFen.isBridge,
        trees: whisperingFen.trees, crowns: ["willow", "willow", "birch", "oak", "willow"],
        grass: ["#8fa87e", "#698a6b", "#47695c"],
        washes: [[13, 12, 150, "#4f847c"], [6, 16, 130, "#59826c"], [18, 7, 130, "#9ab07b"]],
        track: ["#7d8e66", "#919169", "#b7ae86", "#d8d1a8"],
        bank: ["#678560", "#686c54", "#989375", "#9bc0a2"],
        waterColors: ["#295f68", "#418082", "#7fb2a4"],
        flowers: ["#e8dfa8", "#c2d4b0", "#d4b8d8"], seed: 9415,
    },
    [Zone.BriarwoodVale]: {
        size: OUTER_SIZE, path: briarwoodVale.isPath, water: briarwoodVale.isWater, bridge: briarwoodVale.isBridge,
        trees: briarwoodVale.trees, crowns: ["oak", "copper", "willow", "oak", "bramble"],
        grass: ["#99ad78", "#729164", "#4f7158"],
        washes: [[14, 6, 135, "#b7ba7f"], [8, 10, 140, "#52826c"], [18, 18, 135, "#8da268"]],
        track: ["#849062", "#99936a", "#c0ae82", "#e2d5a8"],
        bank: ["#6d8858", "#716d52", "#a29574", "#a6c296"],
        waterColors: ["#2d6569", "#468684", "#86b6a0"],
        flowers: ["#efc4b2", "#ebd596", "#c6b4d4"], seed: 4140,
    },
    [Zone.FrostpeakPass]: {
        size: OUTER_SIZE, path: frostpeakPass.isPath, water: frostpeakPass.isWater, bridge: frostpeakPass.isBridge,
        trees: frostpeakPass.trees, crowns: ["pine", "pine", "pine", "birch", "pine"],
        grass: ["#92a486", "#6b8770", "#4d6b62"],
        washes: [[10, 18, 135, "#b3be98"], [15, 13, 140, "#4b7784"], [6, 6, 130, "#8ea48c"]],
        track: ["#7a8870", "#898874", "#b2aea0", "#d9d8c8"],
        bank: ["#6a8878", "#656d68", "#959e8e", "#a2c5be"],
        waterColors: ["#315f72", "#4b8394", "#8db8be"],
        flowers: ["#e0e6d2", "#b8cde0", "#d8c4a0"], seed: 4057,
    },
};

export function districtTheme(zone: number) {
    return themes[zone]!;
}
