import { linearColor } from "./color";
import type { Look } from "./palette";

import type { ShapeData } from "./scene-kit";
import { beam, fence, lilyPad, reed } from "./soft-shapes";
import { CROWN_FORMS, crown, log, ORCHARD_FORMS, orchardCrown, pine, snowPine, stump, trunk, TRUNK_FORMS, willow } from "./tree-shapes";
import { boulder, BOULDER_FORMS, pebble, scree } from "./rock-shapes";
import { bush, fern, flower, shrub, tallGrass, tuft } from "./plant-shapes";
import { fallSheet, foam } from "./water-shapes";
import { DetailKind, hash01, type DetailInstance } from "./detail-kinds";

type DetailShape = {
    readonly mesh: string;
    /** Build shape variant `index`, below `variants`. Kinds without variants ignore it. */
    readonly build: (index: number) => ShapeData;
    readonly variants?: number;
    readonly looks: readonly Look[];
    /** Pick the shape variant from the piece's `variant` instead of a hash of its place. Such a kind lists one look per shape. */
    readonly formByVariant?: boolean;
};

/** Which shape variant a placed piece uses. It hashes the position, so shape and color vary apart. */
export function shapeVariant(piece: DetailInstance, variants: number, byVariant = false) {
    if (byVariant) return piece.variant % variants;
    return Math.floor(hash01(17, Math.floor(piece.x * 8), Math.floor(piece.z * 8), 4) * variants);
}

const look = (hex: string, roughness = 0.9, flows = false): Look => ({ color: linearColor(hex), roughness, ...(flows && { flows }) });
/** Shared by the verge and the phone tier's distant forest. */
export const canopyTones = ["#52784a", "#5f8550", "#4f7256", "#c3d3cd"] as const;
/** For a mesh whose parts carry their own colors. */
const painted = look("#ffffff", 0.8);
/** Falling water and its foam: their own colors with pale bands that run down them, and a wet sheen. */
const wet = look("#ffffff", 0.25, true), foaming = look("#ffffff", 0.6, true);

/** The most triangles one detail shape variant may have. Pieces repeat by the thousand, so each one stays small. */
export const SHAPE_TRIANGLES = 1600;

/**
 * Mesh and color variants per detail kind. Each kind draws as one shared mesh per variant, so a
 * district costs one batch per kind, variant and look, however many pieces the generators placed.
 * A new kind is one row.
 */
export const detailShapes: Readonly<Record<DetailKind, DetailShape>> = {
    [DetailKind.TreeTrunk]: { mesh: "trunk", build: trunk, variants: TRUNK_FORMS, looks: [look("#6f5038"), look("#d9d2c0"), look("#5a4332")] },
    [DetailKind.TreeCrown]: {
        mesh: "crown", build: crown, variants: CROWN_FORMS,
        // Meadow trees take the first five, then three deep forest greens, then amber and rust for autumn districts (`crowns` in `biomes.ts`).
        looks: [look("#79a84c"), look("#aac854"), look("#469061"), look("#c6ae45"), look("#cc7640"), look("#397857"), look("#65994b"), look("#36695f"),
            look("#d6a03e"), look("#b4573a")],
    },
    [DetailKind.Bush]: { mesh: "bush", build: bush, variants: 3, looks: [look("#6d8f4a"), look("#86964c"), look("#557a48")] },
    [DetailKind.Boulder]: { mesh: "boulder", build: boulder, variants: BOULDER_FORMS, looks: [look("#a7a59a", 0.8), look("#8f8e85", 0.8), look("#b5ae9c", 0.8)] },
    [DetailKind.Tuft]: { mesh: "tuft", build: tuft, variants: 3, looks: [look("#8aa857"), look("#73964e"), look("#a6b964")] },
    [DetailKind.Flower]: { mesh: "flower", build: flower, variants: 5, looks: Array(5).fill(painted), formByVariant: true },
    [DetailKind.Cobble]: { mesh: "pebble", build: pebble, variants: 3, looks: [look("#b9ac90", 0.85), look("#a39a84", 0.85), look("#c9bd9f", 0.85)] },
    [DetailKind.Reed]: { mesh: "reed", build: reed, variants: 2, looks: [painted] },
    [DetailKind.Log]: { mesh: "log", build: log, looks: [look("#8a6444")] },
    [DetailKind.Stump]: { mesh: "stump", build: stump, looks: [look("#8a6444")] },
    [DetailKind.Fern]: { mesh: "fern", build: fern, variants: 3, looks: [look("#3f8046"), look("#4d8f4a")] },
    [DetailKind.Ledge]: { mesh: "scree", build: scree, variants: 2, looks: [look("#a39684", 0.85), look("#8f8a7c", 0.85)] },
    [DetailKind.Plank]: { mesh: "beam", build: beam, looks: [look("#b08a5c", 0.8), look("#9c774d", 0.8)] },
    [DetailKind.Rail]: { mesh: "beam", build: beam, looks: [look("#7a5a40", 0.85)] },
    [DetailKind.Fence]: { mesh: "fence", build: fence, looks: [painted] },
    [DetailKind.Canopy]: { mesh: "crown", build: crown, variants: CROWN_FORMS, looks: canopyTones.map(hex => look(hex)) },
    [DetailKind.Pine]: { mesh: "pine", build: pine, variants: 3, looks: [look("#4a6f52"), look("#55784f"), look("#3f6657")] },
    [DetailKind.SnowPine]: { mesh: "snow-pine", build: snowPine, variants: 3, looks: [painted] },
    [DetailKind.Paver]: { mesh: "pebble", build: pebble, variants: 3, looks: [look("#c8b797"), look("#b39e7e"), look("#d5c19b"), look("#a79f8a")] },
    [DetailKind.LilyPad]: { mesh: "lily", build: lilyPad, variants: 2, looks: [painted] },
    [DetailKind.TallGrass]: { mesh: "tall-grass", build: tallGrass, variants: 3, looks: [painted] },
    [DetailKind.Shrub]: { mesh: "shrub", build: shrub, variants: 4, looks: Array(4).fill(painted), formByVariant: true },
    [DetailKind.Fall]: { mesh: "fall", build: fallSheet, looks: [wet] },
    [DetailKind.Foam]: { mesh: "foam", build: foam, looks: [foaming] },
    [DetailKind.Willow]: { mesh: "willow", build: willow, variants: 2, looks: [look("#7aa24e"), look("#93b25a")] },
    [DetailKind.Orchard]: { mesh: "orchard", build: orchardCrown, variants: ORCHARD_FORMS, looks: Array(ORCHARD_FORMS).fill(painted), formByVariant: true },
};
