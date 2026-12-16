import { sphere } from "@dylanebert/shallot";
import { linearColor } from "./color";
import type { Look } from "./palette";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

import type { ShapeData } from "./scene-kit";
import { beam, bush, crown, log, stone, trunk } from "./soft-shapes";
import { DetailKind, hash01, type DetailInstance } from "./detail";

/** A unit cone (radius 0.5, height 1, base at y = -0.5) with flat side normals, in Shallot's vertex layout. */
export function cone(sides = 6): ShapeData {
    const floats: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
        const mid = (a0 + a1) / 2;
        // Side normal tilted up by the cone's slope (radius 0.5 over height 1).
        const nx = Math.sin(mid) * 0.894, nz = Math.cos(mid) * 0.894, ny = 0.447;
        const base = floats.length / FLOATS_PER_VERTEX;
        for (const [x, y, z] of [[Math.sin(a0) * 0.5, -0.5, Math.cos(a0) * 0.5], [Math.sin(a1) * 0.5, -0.5, Math.cos(a1) * 0.5], [0, 0.5, 0]] as const) {
            floats.push(x, y, z, 0, nx, ny, nz, 0);
        }
        indices.push(base, base + 1, base + 2);
    }
    return { vertices: new Float32Array(floats), indices: new Uint32Array(indices) };
}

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

/**
 * Mesh and color variants per detail kind. Each kind draws as one shared mesh, so a district costs one
 * batch per kind and look, however many pieces the generators placed. A new kind is one row.
 */
export const detailShapes: Readonly<Record<DetailKind, DetailShape>> = {
    [DetailKind.TreeTrunk]: { mesh: "trunk", build: trunk, looks: [look("#7a5a40")] },
    [DetailKind.TreeCrown]: {
        mesh: "crown", build: crown, variants: 4,
        looks: [look("#6aa84f"), look("#7cb358"), look("#5a9a4a"), look("#8fbf5a"), look("#d79a45")],
    },
    [DetailKind.Bush]: { mesh: "bush", build: bush, variants: 3, looks: [look("#5f9a48"), look("#7a9a4a")] },
    [DetailKind.Boulder]: { mesh: "boulder", build: stone, variants: 3, looks: [look("#a7a59a", 0.8), look("#96948a", 0.8)] },
    [DetailKind.Tuft]: { mesh: "tuft", build: () => cone(5), looks: [look("#6c9a4f")] },
    [DetailKind.Flower]: { mesh: "flower", build: () => sphere(0.5, 5, 3), looks: [look("#f2d14b", 0.6), look("#e9e4f2", 0.6), look("#d86a8a", 0.6), look("#8a7ad9", 0.6)] },
    [DetailKind.Cobble]: { mesh: "cobble", build: () => sphere(0.5, 6, 3), looks: [look("#b3a68a", 0.85)] },
    [DetailKind.Reed]: { mesh: "reed", build: () => cone(4), looks: [look("#7f9a52")] },
    [DetailKind.Log]: { mesh: "log", build: log, looks: [look("#8a6444")] },
    [DetailKind.Stump]: { mesh: "stump", build: trunk, looks: [look("#8a6444")] },
    [DetailKind.Fern]: { mesh: "fern", build: () => cone(5), looks: [look("#4d8a46")] },
    [DetailKind.Ledge]: { mesh: "ledge", build: stone, variants: 3, looks: [look("#a08c72", 0.85)] },
    [DetailKind.Plank]: { mesh: "beam", build: beam, looks: [look("#b08a5c", 0.8), look("#9c774d", 0.8)] },
    [DetailKind.Rail]: { mesh: "beam", build: beam, looks: [look("#7a5a40", 0.85)] },
};
