import { linearColor } from "./color";
import type { Look } from "./palette";

import type { ShapeData } from "./scene-kit";
import { beam, bush, crown, flower, lilyPad, log, reed, stone, trunk, tuft, pine, snowPine } from "./soft-shapes";
import { DetailKind, hash01, type DetailInstance } from "./detail";

type DetailShape = {
    readonly mesh: string;
    /** Build shape variant `index`, below `variants`. Kinds without variants ignore it. */
    readonly build: (index: number) => ShapeData;
    readonly variants?: number;
    readonly looks: readonly Look[];
};

/** Which shape variant a placed piece uses. It hashes the position, so shape and color vary apart. */
export function shapeVariant(piece: DetailInstance, variants: number) {
    return Math.floor(hash01(17, Math.floor(piece.x * 8), Math.floor(piece.z * 8), 4) * variants);
}

const look = (hex: string, roughness = 0.9): Look => ({ color: linearColor(hex), roughness });
/** For a mesh whose parts carry their own colors. */
const painted = look("#ffffff", 0.8);

/**
 * Mesh and color variants per detail kind. Each kind draws as one shared mesh, so a district costs one
 * batch per kind and look, however many pieces the generators placed. A new kind is one row.
 */
export const detailShapes: Readonly<Record<DetailKind, DetailShape>> = {
    [DetailKind.TreeTrunk]: { mesh: "trunk", build: trunk, looks: [look("#6f5038"), look("#d9d2c0"), look("#5a4332")] },
    [DetailKind.TreeCrown]: {
        mesh: "crown", build: crown, variants: 6,
        // Meadow trees take the first five; the last three are the deep greens of a forest.
        looks: [look("#79a84c"), look("#aac854"), look("#469061"), look("#c6ae45"), look("#cc7640"), look("#397857"), look("#65994b"), look("#36695f")],
    },
    [DetailKind.Bush]: { mesh: "bush", build: bush, variants: 3, looks: [look("#6d8f4a"), look("#86964c"), look("#557a48")] },
    [DetailKind.Boulder]: { mesh: "boulder", build: stone, variants: 3, looks: [look("#a7a59a", 0.8), look("#8f8e85", 0.8), look("#b5ae9c", 0.8)] },
    [DetailKind.Tuft]: { mesh: "tuft", build: tuft, variants: 4, looks: [look("#8aa857"), look("#73964e"), look("#a6b964")] },
    [DetailKind.Flower]: { mesh: "flower", build: flower, variants: 5, looks: [painted] },
    [DetailKind.Cobble]: { mesh: "cobble", build: stone, variants: 3, looks: [look("#b9ac90", 0.85), look("#a39a84", 0.85), look("#c9bd9f", 0.85)] },
    [DetailKind.Reed]: { mesh: "reed", build: reed, variants: 3, looks: [painted] },
    [DetailKind.Log]: { mesh: "log", build: log, looks: [look("#8a6444")] },
    [DetailKind.Stump]: { mesh: "stump", build: trunk, looks: [look("#8a6444")] },
    [DetailKind.Fern]: { mesh: "fern", build: tuft, variants: 4, looks: [look("#3f8046"), look("#4d8f4a")] },
    [DetailKind.Ledge]: { mesh: "ledge", build: stone, variants: 3, looks: [look("#a08c72", 0.85)] },
    [DetailKind.Plank]: { mesh: "beam", build: beam, looks: [look("#b08a5c", 0.8), look("#9c774d", 0.8)] },
    [DetailKind.Rail]: { mesh: "beam", build: beam, looks: [look("#7a5a40", 0.85)] },
    [DetailKind.Canopy]: { mesh: "crown", build: crown, variants: 6, looks: [look("#52784a"), look("#5f8550"), look("#4f7256"), look("#c3d3cd")] },
    [DetailKind.Pine]: { mesh: "pine", build: pine, variants: 3, looks: [look("#4a6f52"), look("#55784f"), look("#3f6657")] },
    [DetailKind.SnowPine]: { mesh: "snow-pine", build: snowPine, variants: 3, looks: [painted] },
    [DetailKind.Paver]: { mesh: "cobble", build: stone, variants: 3, looks: [look("#c8b797"), look("#b39e7e"), look("#d5c19b"), look("#a79f8a")] },
    [DetailKind.LilyPad]: { mesh: "lily", build: lilyPad, variants: 4, looks: [painted] },
};
