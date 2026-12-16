import { Zone } from "../../domain/map";

/** What grows in a district. A district without a row is broadleaf meadow and forest. */
export type Biome = {
    /** Share of trees that are conifers, 0–1. */
    readonly pine: number;
    /** Conifers carry frost. */
    readonly frosted?: boolean;
};

const broadleaf: Biome = { pine: 0 };

const byZone: Readonly<Record<number, Biome>> = {
    [Zone.HighlandPines]: { pine: 0.85 },
    [Zone.SuncrestRidge]: { pine: 0.45 },
    [Zone.FrostpeakPass]: { pine: 1, frosted: true },
    [Zone.Mistwood]: { pine: 0.5 },
    [Zone.OrchardUplands]: { pine: 0.12 },
};

export function biomeOf(zone: number): Biome {
    return byZone[zone] ?? broadleaf;
}
