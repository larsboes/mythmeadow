/** The Blender clearance check of a fitted kit: surfaces that must stay apart in motion and sleeve seams that must stay joined. */
import { join } from "node:path";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { defaultWardrobe, type Wardrobe } from "../src/domain/characters";
import { limit, steps } from "../src/domain/tailoring";
import { fitJoints, tailorFigure } from "../src/client/render/avatar/avatar-tailoring";
import { decodeLook, type BoundLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { fittedLook, type Study } from "../src/client/render/avatar/avatar-cast";
import { readPacked } from "../src/client/render/avatar/avatar-glb";
import { poseKit } from "../src/client/render/avatar/avatar-skeleton";
import type { FittedMesh } from "../src/client/render/avatar/avatar-study";
import { faceCount, vertexCount } from "../src/client/render/mesh";
import { bindings, type RigPose } from "../src/client/render/avatar/avatar-rig";
import { weigh } from "./avatar-parts/weights";
import { blender } from "./blender";

/** A validated Studio selection and its complete decoded panel set. */
export type PoseFit = { study: Study; style: Wardrobe; kit: FittedMesh[] };

/** Verify the candidate against its own Studio row, even before a runtime mesh exists. */
export function candidateFit(study: Study, encoded: BoundLook): PoseFit {
    const core = new Set<string>([...bindings, "skirt"]);
    const panels = Object.keys(encoded).filter(key => !core.has(key)).sort();
    const expected = Object.keys(study.pieces).sort();
    if (panels.length !== expected.length || panels.some((p, i) => p !== expected[i])) {
        throw new Error(`${study.key}: expected bound panels [${expected}], got [${panels}]`);
    }
    const style = { ...defaultWardrobe };
    study.dress(style);
    if (fittedLook(study.character, style) !== study.key) {
        throw new Error(`${study.key}: Studio preset selects another cut`);
    }
    const kit = decodeLook(encoded);
    for (const part of kit) {
        const { vertices, normals, detailUVs, faces } = part;
        const count = vertexCount(part);
        if (!count || !faces.length || normals?.length !== vertices.length ||
            !normals.every(Number.isFinite) || detailUVs?.length !== 2 * count || faces.some(i => i >= count)) {
            throw new Error(`${study.key}: invalid geometry, normals or UVs on ${part.panel ?? part.binding}`);
        }
    }
    return { study, style, kit };
}

// Rowan's shirt shares the body mesh. The other sleeve heads meet separate garment panels.
const sleeveAnchors: Partial<Record<Study["key"], FittedMesh["panel"] | "body">> = {
    "linnea-coastal": "blouse",
    "linnea-stockholm": "jacket",
    "linnea-fjord": "tunic", "linnea-boulevard": "trench", "linnea-tweed": "jacket",
    "linnea-midsummer": "blouse",
    "linnea-breeze": "tunic",
    "linnea-riviera": "blouse",
    "linnea-rose": "jacket",
    "linnea-islands": "blouse",
    "mei-tea": "blouse",
    "mei-pearl": "tunic",
    "mei-camellia": "jacket",
    "mei-terrace": "blouse",
    "kit-sound": "blouse",
    "kit-poppy": "blouse",
    "mira-inlet": "blouse",
    "mira-cloud": "tunic",
    "mira-orchid": "jacket",
    "jun-chic": "trench", "ren-chic": "trench", "rowan-chic": "trench",
    "rowan-ridge": "jacket", "jun-rambler": "tunic", "ren-promenade": "jacket", "rowan-aviator": "jacket",
    "jun-coast": "blouse", "ren-sunday": "blouse", "rowan-linen": "blouse",
    "mei-gallery": "blouse", "kit-harbour": "blouse",
    "mira-wayfarer": "blouse", "mira-creekside": "blouse", "mira-chic": "trench",
    "mei-faire": "blouse", "jun-scout": "tunic", "ren-orchard": "jacket", "rowan-keeper": "body",
};

// These transfers have separate sleeve groups even when the original had none to check.
const sharedAnchors: typeof sleeveAnchors = {
    ...sleeveAnchors, "mira-study": "blouse", "kit-survey": "vest", "mei-archivist": "bodice",
};

function anchor(study: Study) {
    return "pattern" in study ? sharedAnchors[study.pattern] : sleeveAnchors[study.key];
}

/** Give a kit decoded from packed pieces the skin weights that its part files would hold. */
export function weighKit({ study, kit, ...fit }: PoseFit, packed: BoundLook): PoseFit {
    return { ...fit, study, kit: kit.map(part => {
        const { formula, ...skin } = weigh(readPacked(packed[part.panel ?? part.binding!]!), part.binding, study.recipe.joints);
        return formula ? part : { ...part, ...skin };
    }) };
}

/** Check both surfaces that must stay apart and sleeve seams that must stay joined. */
export function hasClearancePair({ kit, study }: PoseFit) {
    return !!anchor(study) || kit.some(part => part.binding === "skirt" || part.binding === "coat" ||
        part.binding === "waves" || part.binding === "bag");
}

/** Pose the kit as the game does, then check triangle intersections in Blender. */
export async function checkFit(dir: string, { study, kit: parts, style: base }: PoseFit) {
    const sleeveAnchor = anchor(study);
    // Keep both leg options, even when only one is visible.
    const kit = parts.filter(({ binding, panel }) => binding !== "body" || (panel ?? binding) === sleeveAnchor);
    const { key: name, recipe: { joints } } = study;
    console.info(`Checking garment clearance: ${name} in ${dir}`);
    const poses: RigPose[] = ["rest", "poised", "heroic", ...gaitFrames.flatMap(frame =>
        [gaitPose("walk", frame), gaitPose("run", frame)])];
    const topology = kit.map(part => ({ binding: part.binding, panel: part.panel, count: vertexCount(part),
        faces: Array.from({ length: faceCount(part) }, (_, i) => Array.from(part.faces.subarray(3 * i, 3 * i + 3))) }));
    const max = steps.indexOf(limit), min = steps.indexOf(-limit);
    const fits = {
        original: {},
        full: { stature: max, legs: max, build: max, shoulders: max, hips: max, waist: max,
            flare: max, hem: max, pleats: max, hairLength: max, volume: max },
        slim: { stature: min, legs: min, build: min, shoulders: min, hips: min, waist: min,
            flare: min, hem: min, pleats: min, hairLength: min, volume: min },
        wide: { stature: min, legs: max, build: min, shoulders: min, hips: max, waist: min,
            flare: max, hem: min, pleats: min, hairLength: max, volume: min },
        long: { stature: max, legs: min, build: max, shoulders: max, hips: min, waist: max,
            flare: min, hem: max, pleats: max, hairLength: max, volume: max },
    };
    const samples = [];
    for (const [label, fit] of Object.entries(fits)) {
        const style = { ...base, ...fit };
        const groups = tailorFigure(study, kit, style);
        const pivots = fitJoints(joints, style);
        for (const rigPose of poses) {
            const sample = label + "-" + rigPose;
            const posed = poseKit(groups, rigPose, pivots);
            const vertices = new Float32Array(posed.reduce((sum, mesh) => sum + mesh.vertices.length, 0));
            let at = 0;
            for (const mesh of posed) {
                vertices.set(mesh.vertices, at);
                at += mesh.vertices.length;
            }
            await Bun.write(join(dir, sample + ".bin"), vertices);
            samples.push(sample);
        }
    }
    await Bun.write(join(dir, "fit.json"), JSON.stringify({ name, topology, poses: samples, sleeveAnchor }));
    await blender("character/check_fit.py", dir);
}
