import { Zone } from "../../domain/map";
import { Ground, type GroundKind } from "../../domain/terrain/ground";

/** What grows in a district and how its ground reads. A district without a row is broadleaf meadow. */
export type Biome = {
    /** Share of trees that are conifers, 0–1. */
    readonly pine: number;
    /** Conifers and the far canopy carry snow. */
    readonly frosted?: boolean;
    /** Two ground tones per kind that replace the valley's own, as in `ground-tones.ts`. */
    readonly ground?: Readonly<Partial<Record<GroundKind, readonly [string, string]>>>;
};

const broadleaf: Biome = { pine: 0 };

const byZone: Readonly<Record<number, Biome>> = {
    [Zone.HighlandPines]: { pine: 0.85, ground: { [Ground.Grass]: ["#5f8853", "#7f9f5c"], [Ground.Thicket]: ["#46684a", "#5a7850"] } },
    [Zone.SuncrestRidge]: { pine: 0.45 },
    [Zone.FrostpeakPass]: {
        pine: 1, frosted: true,
        ground: {
            [Ground.Grass]: ["#cfdcd8", "#e8efee"], [Ground.Thicket]: ["#b3c6c0", "#cbd9d4"],
            [Ground.Path]: ["#b8b2a6", "#cdc8bc"], [Ground.Water]: ["#6f9fb0", "#86b3c0"],
        },
    },
    [Zone.Mistwood]: { pine: 0.5, ground: { [Ground.Grass]: ["#5f846a", "#7b9c79"], [Ground.Thicket]: ["#456559", "#57776a"] } },
    [Zone.OrchardUplands]: { pine: 0.12 },
    // Wet, dark ground under still water.
    [Zone.WhisperingFen]: { pine: 0.1, ground: { [Ground.Grass]: ["#5c7f4c", "#7a9455"], [Ground.Thicket]: ["#46653f", "#587548"], [Ground.Water]: ["#3c7272", "#4c8580"], [Ground.Path]: ["#b39f7c", "#c6b490"] } },
    // Dune grass that pales toward the sand.
    [Zone.Coast]: { pine: 0.2, ground: { [Ground.Grass]: ["#86a05c", "#a7b56c"], [Ground.Sand]: ["#e2cf9b", "#efe1b6"], [Ground.Water]: ["#3f8fa3", "#58a8b6"] } },
    [Zone.Shellbank]: { pine: 0, ground: { [Ground.Grass]: ["#8ba660", "#abb970"], [Ground.Sand]: ["#e6d4a2", "#f2e6bf"], [Ground.Water]: ["#3f8fa3", "#58a8b6"] } },
};

/** The biome of a district, or the broadleaf default for a zone without a row or outside every district. */
export function biomeOf(zone: number | undefined): Biome {
    return (zone === undefined ? undefined : byZone[zone]) ?? broadleaf;
}
