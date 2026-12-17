import reference from "../../../../art/characters/mira-wayfarer.json";
import field from "../../../../art/characters/mira-study.json";
import chic from "../../../../art/characters/mira-chic.json";
import camellia from "../../../../art/characters/mei-camellia.json";
import { shoeChoice, wardrobe, type Wardrobe, type shoeChoices } from "../../../domain/characters";
import type { Study, StudyName } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";
import { bootLift } from "./avatar-travel";
import { mapVec3s, smooth, type Vec3 } from "../mesh";
import { addShoes, illustratedPair } from "./avatar-separates";
import { decodeMesh, readLook } from "./avatar-mesh-codec";

type Piece = typeof import("../../../../art/characters/meshes/mira-shoes").pieces[number];
type Pair = typeof shoeChoices[number]["key"];
const decoded = new Map<Piece, FittedMesh>();
let library: Promise<Readonly<Record<Piece, Uint8Array>>> | undefined;
let loaded: Readonly<Record<Piece, Uint8Array>> | undefined;

/** One shared last. Read its file once; decode only the pieces the player selects. */
export async function loadShoes() {
    library ??= import("../../../../art/characters/meshes/mira-shoes").then(readLook) as Promise<Record<Piece, Uint8Array>>;
    loaded = await library;
}

// Replace the original instep or shadowed leg rather than stacking two feet.
const exposed: Partial<Record<StudyName, Piece>> = {
    "mira-festival": "calves", "mei-gallery": "bare", "mei-faire": "bare",
    "mei-camellia": "tights", "linnea-tweed": "tights", "kit-rose": "tights",
};
const insteps: Partial<Record<StudyName, Piece>> = {
    "mira-promenade": "sock", "mira-chic": "hose", "linnea-stockholm": "hose",
    "mei-camellia": "plum", "linnea-tweed": "plum", "kit-rose": "plum",
};

/** Shift each shoe as a rigid unit. Rebase the exposed skin and cloth before applying wardrobe dyes. */
function piece(study: Study, name: Piece, binding: "boot" | "leg", cuff = 0): FittedMesh {
    let source = decoded.get(name);
    if (!source) {
        if (!loaded) throw new Error("Load the shoe kit before selecting a pair.");
        source = { ...decodeMesh(loaded[name]), binding };
        decoded.set(name, source);
    }
    const { pigments, shape } = study.recipe;
    const offset = shape.stance - reference.shape.stance;
    const vertices = mapVec3s(source.vertices, (x, y, z): Vec3 => {
        // Stretch the trouser bridge from its ankle seam to just inside the original cuff.
        const height = name === "twill" ? .29 + (y - .29) * (cuff + .05 - .29) / (.61 - .29) : y;
        return [x + Math.sign(x) * offset, height, z];
    });
    if (binding === "boot" || name === "sock" || name === "ribbing") return { ...source, vertices };
    const gain = pigments.skin.map((skin, i) => {
        if (name === "twill") return pigments.trousers[i]! / field.pigments.trousers[i]!;
        if (name === "hose" || name === "plum" || name === "tights") {
            const base = name === "hose" ? chic : camellia;
            return (.54 * pigments.trousers[i]! + .19 * skin) /
                (.54 * base.pigments.trousers[i]! + .19 * reference.pigments.skin[i]!);
        }
        return skin / reference.pigments.skin[i]!;
    });
    const vertexColors = mapVec3s(source.vertexColors!, (r, g, b): Vec3 => [r * gain[0]!, g * gain[1]!, b * gain[2]!]);
    return { ...source, vertices, vertexColors };
}

/** A separate bottom needs uncovered legs, not the original trousers or their baked shadows. */
export function separateLegs(study: Study, kit: FittedMesh[], style: Wardrobe) {
    const legs = piece(study, wardrobe.bottom[style.bottom] === "Trousers" ? "ankle" : "bare", "leg");
    const pair = shoeChoice(style.footwear);
    const feet: FittedMesh[] = [];
    if (!style.footwear || !style.independentShoes && study.outfitShoes === style.footwear) {
        feet.push(...kit.filter(part => part.binding === "boot"));
    } else if (pair) {
        feet.push(piece(study, pair.key, "boot"));
        if (pair.key === "pumps") feet.push(piece(study, "foot", "leg"));
    } else {
        feet.push(...fittedPair(study, style));
    }
    let shaft = 0;
    for (const mesh of feet) {
        if (mesh.binding !== "boot") continue;
        for (let i = 1; i < mesh.vertices.length; i += 3) shaft = Math.max(shaft, mesh.vertices[i]!);
    }
    return { legs, feet, shaft };
}

function fittedPair(study: Study, style: Wardrobe) {
    const meshes: FittedMesh[] = [];
    addShoes(meshes, illustratedPair(style, 0), study.recipe.shape.stance);
    for (const mesh of meshes) mesh.binding = "boot";
    return meshes;
}

/** Every cut uses its own hem, even on a borrowed outfit. Keep the rest kit intact for Outfit shoes. */
export function fitShoes(study: Study, kit: FittedMesh[], pair: Pair | Wardrobe): FittedMesh[] {
    const pattern = "pattern" in study ? study.pattern : study.key;
    const leg = exposed[pattern];
    const parts = kit.filter(part => part.binding !== "boot" && !(part.binding === "leg" && leg));
    if (leg) parts.push(piece(study, leg, "leg"));
    if (typeof pair === "string") parts.push(piece(study, pair, "boot"));
    else parts.push(...fittedPair(study, pair));
    let cuff = Infinity;
    for (const part of parts) {
        if (part.binding !== "leg") continue;
        for (let o = 1; o < part.vertices.length; o += 3) cuff = Math.min(cuff, part.vertices[o]!);
    }
    if (pattern === "mira-promenade") parts.push(piece(study, "ribbing", "leg"));
    else if (cuff > .18) {
        if (cuff > .31) parts.push(piece(study, "twill", "leg", cuff));
        parts.push(piece(study, "ankle", "leg"));
    }
    if (pair === "pumps") parts.push(piece(study, insteps[pattern] ?? "foot", "leg"));
    if (typeof pair !== "string") {
        const { height } = illustratedPair(pair, 0);
        const shaft = height + (height > .18 ? bootLift(pair) : 0);
        // Keep the entire calf inside high shafts, including on the leading leg.
        for (const [index, part] of parts.entries()) {
            if (part.binding !== "leg" || shaft < .3) continue;
            const vertices = mapVec3s(part.vertices, (x, y, z) => {
                const center = Math.sign(x) * study.recipe.shape.stance;
                const tuck = smooth(shaft + .036, shaft - .06, y);
                return [x + (center - x) * tuck * .54, y, z * (1 - tuck * .54)];
            });
            parts[index] = { ...part, vertices };
        }
    }
    return parts;
}
