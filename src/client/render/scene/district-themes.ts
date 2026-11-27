import type { Region } from "../../../domain/terrain/region";
import { regions, Zone } from "../../../domain/map";
import type { FoliageKind } from "./foliage";
import type { CoverKind } from "./ground-cover";
import type { Rock } from "./terraces";

type TileRule = (x: number, z: number) => boolean;
type Wash = readonly [x: number, z: number, radius: number, color: string];

/** Palettes and placement hints: art only. */
type ThemeArt = {
    crowns: readonly FoliageKind[];
    grass: readonly [string, string, string];
    washes: readonly Wash[];
    track: readonly [string, string, string, string];
    bank: readonly [string, string, string, string];
    waterColors: readonly [string, string, string];
    flowers: readonly [string, string, string];
    seed: number;
    paving?: boolean;
    /** Cliff stone; the grass rim always follows `grass`. */
    stone?: Omit<Rock, "lip" | "snowline">;
    /** Terraces at or above this level carry snow. */
    snowline?: number;
    /** Dry, middle, and wet sand for beaches. */
    sand?: readonly [string, string, string];
    /** Biome ground cover for the two clump layers, most common first. */
    cover?: readonly [CoverKind, CoverKind];
    ocean?: true;
};

/** Mid-grass hex color for any district (including Home Farm) so shared seams blend seamlessly. */
export function districtGrassMid(zone: number): string {
    return themes[zone]?.grass[1] ?? "#7f9962";
}

/** Mid-track hex color for any district (including Home Farm) so cross-border roads blend smoothly. */
export function districtTrackMid(zone: number): string {
    return themes[zone]?.track[2] ?? "#c0ad7d";
}

const themes: Partial<Record<number, ThemeArt>> = {
    [Zone.Willowbank]: {
        crowns: ["willow", "oak", "willow", "birch", "oak"],
        grass: ["#abb580", "#819e69", "#607f60"],
        washes: [[6, 2, 130, "#e2cc8a"], [5, 6, 92, "#c4b982"], [9, 8, 155, "#4d866a"],
            [2, 9, 140, "#426b58"], [15, 14, 146, "#8b9d63"], [5, 18, 100, "#d1be82"]],
        track: ["#909963", "#a6a170", "#d0b98a", "#ebe0ae"],
        bank: ["#78915c", "#7b7656", "#b2a27b", "#b6ce9f"],
        waterColors: ["#2c696b", "#478e86", "#8ebda2"],
        flowers: ["#f3dfad", "#e8b182", "#c4c1da"], seed: 1053,
        cover: ["clover", "tallgrass"],
    },
    [Zone.LanternReach]: {
        crowns: ["birch", "copper", "pine", "copper", "pine"],
        grass: ["#b1b07a", "#929969", "#686e55"],
        washes: [[8, 1, 125, "#dbc48b"], [5, 8, 164, "#618471"], [11, 6, 151, "#c3b37c"],
            [12, 11, 130, "#4f6c61"], [17, 17, 145, "#d7ab75"], [6, 16, 130, "#70755b"]],
        track: ["#a49a68", "#a18c68", "#cdb48d", "#ede0b9"],
        bank: ["#848e5b", "#7f715e", "#a99d84", "#a8c0b3"],
        waterColors: ["#355d69", "#4a8390", "#8cb2b5"],
        flowers: ["#e6d89d", "#d49d7d", "#98bdab"], seed: 7067, paving: true,
        cover: ["tallgrass", "mushrooms"],
    },
    [Zone.Mistwood]: {
        crowns: ["pine", "willow", "pine", "birch", "willow"],
        grass: ["#9da785", "#728b70", "#536f62"],
        washes: [[7, 1, 113, "#bfc28e"], [7, 7, 136, "#c5b481"], [12, 6, 124, "#536d7e"],
            [5, 12, 138, "#496f62"], [10, 15, 140, "#8a9c76"], [17, 15, 151, "#c1a16d"]],
        track: ["#7e8f6a", "#89856c", "#b2a992", "#ddd3b4"],
        bank: ["#6f8e76", "#656f64", "#9b9f87", "#a3c1aa"],
        waterColors: ["#345a65", "#537e85", "#88a8a2"],
        flowers: ["#dcd7a8", "#c89191", "#b5bfd4"], seed: 8139, paving: true,
        cover: ["fern", "moss"],
    },
    [Zone.OrchardUplands]: {
        crowns: ["copper", "oak", "flowering", "birch", "oak"],
        grass: ["#b7be80", "#8fa868", "#65835c"],
        washes: [[6, 12, 130, "#dfc788"], [14, 7, 140, "#c8b97e"], [18, 16, 150, "#68916c"], [10, 18, 120, "#a8b272"]],
        track: ["#999c68", "#aba272", "#d2bc8b", "#eee2b4"],
        bank: ["#7e945d", "#847859", "#b7a780", "#b8cfa2"],
        waterColors: ["#326f72", "#4b928b", "#8fc0a7"],
        flowers: ["#f5d79b", "#e8a596", "#d8e0a8"], seed: 4047,
        cover: ["clover", "tallgrass"],
    },
    [Zone.CloverHollow]: {
        crowns: ["willow", "birch", "oak", "flowering", "willow"],
        grass: ["#9fb681", "#789b6a", "#567d62"],
        washes: [[16, 12, 140, "#bfd192"], [8, 8, 130, "#5c8c72"], [7, 17, 145, "#8ca86d"], [14, 17, 120, "#c5c88a"]],
        track: ["#889665", "#9e9c6e", "#c7b88a", "#e6dcb2"],
        bank: ["#718d5d", "#747356", "#a79d7b", "#a9c79b"],
        waterColors: ["#2d6b6e", "#468c88", "#89bba4"],
        flowers: ["#f3e3b4", "#d6b8e0", "#f0b4b8"], seed: 6107,
        cover: ["clover", "tallgrass"],
    },
    [Zone.HighlandPines]: {
        crowns: ["pine", "pine", "birch", "pine", "copper"],
        grass: ["#96a57c", "#6f8a6b", "#4f6d5c"],
        washes: [[10, 18, 130, "#b6bc88"], [15, 7, 140, "#4c747a"], [5, 8, 125, "#839a72"], [17, 15, 135, "#a6ad7e"]],
        track: ["#7c8a68", "#89846a", "#b4ab91", "#dcd4b7"],
        bank: ["#6c8a72", "#676b62", "#979c84", "#9ebfb0"],
        waterColors: ["#305966", "#4b7b86", "#87aba7"],
        flowers: ["#dce0be", "#e0b892", "#9fc4b6"], seed: 8164,
        cover: ["fern", "heather"],
        stone: { lit: "#9c9a88", shade: "#6f7165", seam: "#4a4d43" },
    },
    [Zone.SuncrestRidge]: {
        crowns: ["pine", "copper", "oak", "birch", "pine"],
        grass: ["#b7bc82", "#8ba169", "#607d5d"],
        washes: [[14, 18, 140, "#d8c488"], [6, 11, 130, "#5c8882"], [10, 6, 130, "#c8b97e"]],
        track: ["#959867", "#a59b6f", "#cdb98b", "#ebe0b4"],
        bank: ["#788e5e", "#7c7358", "#ae9f7a", "#b0c89e"],
        waterColors: ["#336b75", "#4c8b8e", "#8ebcb2"],
        flowers: ["#f2d89d", "#e3a698", "#d6deb0"], seed: 5047,
        cover: ["heather", "tallgrass"],
        stone: { lit: "#b8a07a", shade: "#8a7257", seam: "#5a4935" },
    },
    [Zone.WhisperingFen]: {
        crowns: ["willow", "willow", "birch", "oak", "willow"],
        grass: ["#8fa87e", "#698a6b", "#47695c"],
        washes: [[13, 12, 150, "#4f847c"], [6, 16, 130, "#59826c"], [18, 7, 130, "#9ab07b"]],
        track: ["#7d8e66", "#919169", "#b7ae86", "#d8d1a8"],
        bank: ["#678560", "#686c54", "#989375", "#9bc0a2"],
        waterColors: ["#295f68", "#418082", "#7fb2a4"],
        flowers: ["#e8dfa8", "#c2d4b0", "#d4b8d8"], seed: 9415,
        cover: ["moss", "tallgrass"],
    },
    [Zone.BriarwoodVale]: {
        crowns: ["oak", "copper", "willow", "oak", "bramble"],
        grass: ["#99ad78", "#729164", "#4f7158"],
        washes: [[14, 6, 135, "#b7ba7f"], [8, 10, 140, "#52826c"], [18, 18, 135, "#8da268"]],
        track: ["#849062", "#99936a", "#c0ae82", "#e2d5a8"],
        bank: ["#6d8858", "#716d52", "#a29574", "#a6c296"],
        waterColors: ["#2d6569", "#468684", "#86b6a0"],
        flowers: ["#efc4b2", "#ebd596", "#c6b4d4"], seed: 4140,
        cover: ["fern", "mushrooms"],
    },
    [Zone.FrostpeakPass]: {
        crowns: ["pine", "pine", "pine", "birch", "pine"],
        grass: ["#92a486", "#6b8770", "#4d6b62"],
        washes: [[10, 18, 135, "#b3be98"], [15, 13, 140, "#4b7784"], [6, 6, 130, "#8ea48c"]],
        track: ["#7a8870", "#898874", "#b2aea0", "#d9d8c8"],
        bank: ["#6a8878", "#656d68", "#959e8e", "#a2c5be"],
        waterColors: ["#315f72", "#4b8394", "#8db8be"],
        flowers: ["#e0e6d2", "#b8cde0", "#d8c4a0"], seed: 4057,
        cover: ["alpine", "heather"],
        stone: { lit: "#a9aba3", shade: "#787d78", seam: "#4b524f" }, snowline: 3,
    },
    [Zone.Coast]: {
        crowns: ["pine", "birch", "pine", "oak", "bramble"],
        grass: ["#a9b87f", "#829c6a", "#5f7f60"],
        washes: [[19, 8, 130, "#c3c08a"], [20, 16, 120, "#6f8f68"], [10, 12, 160, "#e8dcae"]],
        track: ["#a59c72", "#b6a97c", "#d9c79a", "#f0e5bf"],
        bank: ["#c9b585", "#b8a275", "#e3d3a6", "#d6ecdf"],
        waterColors: ["#21607a", "#3b8aa0", "#8cc8c4"], ocean: true,
        flowers: ["#f2e2b8", "#c9b8dc", "#f4c2b0"], seed: 6203,
        cover: ["heather", "tallgrass"],
        stone: { lit: "#b3a487", shade: "#82745f", seam: "#57503f" },
        sand: ["#efe2bb", "#e0cd9b", "#bda97c"],
    },
    [Zone.Shellbank]: {
        crowns: ["pine"],
        grass: ["#b9c08e", "#91a777", "#798f65"],
        washes: [[5, 6, 76, "#e2d9a4"]],
        track: ["#9c9f76", "#c0ad83", "#dcca9f", "#eee1bc"],
        bank: ["#c9b585", "#b8a275", "#e3d3a6", "#d6ecdf"],
        waterColors: ["#21607a", "#3b8aa0", "#8cc8c4"], ocean: true,
        flowers: ["#fff0ce", "#dcc8dd", "#f2e2b8"], seed: 8709,
        cover: ["heather", "tallgrass"],
        sand: ["#efe2bb", "#e0cd9b", "#bda97c"],
    },
};

/** A district's art with its tile rules, which always come from the region definition. */
export type DistrictTheme = ThemeArt & {
    region: Region;
    size: number;
    path: TileRule;
    water: TileRule;
    bridge: TileRule;
    trees: Region["trees"];
};

/** Shared water mouths use the dark-water tone on both sides of a district edge. */
export const districtWaterDeep = (zone: number) => themes[zone]?.waterColors[0] ?? "#2f6a6b";

const resolved = new Map<number, DistrictTheme>();

export function districtTheme(zone: number): DistrictTheme {
    let theme = resolved.get(zone);
    if (!theme) {
        const region = regions[zone]!;
        theme = { ...themes[zone]!, region, size: region.size, path: region.isPath,
            // Water continues under bridges, so shorelines and banks run beneath the planks.
            water: (x, z) => region.terrain.is(x, z, "water"),
            bridge: region.isBridge, trees: region.trees };
        resolved.set(zone, theme);
    }
    return theme;
}

const earth: Omit<Rock, "lip" | "snowline"> = { lit: "#a39274", shade: "#77684f", seam: "#4f4536" };
const farmRim = "#7a9566";

/** Cliff colors for a district's terraces. */
export function districtRock(zone: number): Rock {
    const art = themes[zone];
    return { ...(art?.stone ?? earth), lip: art?.grass[1] ?? farmRim, snowline: art?.snowline };
}
