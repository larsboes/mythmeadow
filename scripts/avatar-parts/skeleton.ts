/**
 * Skin weights of a fitted part on the shared skeleton in avatar-skeleton.ts (#32 prototype).
 *
 * Weights come from the same bands as the formula rig: `limbWeights` for how far a point follows its
 * limb, and `rigBands` for where the lower limb takes over. The bag's formula is a translation, so its
 * joint reproduces it exactly. The skirt's formula is a sum of six translations, which needs more than
 * the four joints a glTF vertex holds: each skirt vertex keeps its three strongest terms.
 */
import { bindings, limbWeights, rigBands, rigPose, type RigJoints, type RigMesh, type RigPose } from "../../src/client/render/avatar/avatar-rig";
import { positionScale, type PackedPart } from "../../src/client/render/avatar/avatar-glb";
import type { Study } from "../../src/client/render/avatar/avatar-cast";
import { garmentScale, jointNames, type JointName } from "../../src/client/render/avatar/avatar-skeleton";
import { gaitFrames } from "../../src/client/render/avatar/avatar-gait";
import { smooth, type Vec3 } from "../../src/client/render/mesh";

export { jointNames, skeleton } from "../../src/client/render/avatar/avatar-skeleton";

type Influence = Partial<Record<JointName, number>>;

/** Bindings that always keep the formula rig: a coat follows both legs and the lean with more than four joints. */
const formulaBindings: ReadonlySet<string> = new Set(["coat"]);

/** Split a limb weight between its upper and lower joint across the formula rig's bend band. */
function limb(upper: JointName, lower: JointName, weight: number, band: readonly [number, number, number], y: number, rigid = false): Influence {
    const upperShare = rigid ? 0 : smooth(band[0], band[1], y);
    return { root: 1 - weight, [upper]: weight * upperShare, [lower]: weight * (1 - upperShare) };
}

const moving = [...gaitFrames.flatMap(f => [`walk-${f}`, `run-${f}`] as const), "poised", "heroic"] as const satisfies readonly Exclude<RigPose, "rest">[];

/** The largest magnitude of each skirt term over every frame, to rank the terms per vertex. */
function skirtReach(joints: RigJoints) {
    const reach = { sweep: 0, flare: 0, train: 0, recovery: 0, knee: 0, lift: 0 };
    for (const pose of moving) {
        const f = rigPose(pose, joints);
        reach.sweep = Math.max(reach.sweep, Math.abs(f.leftPitch) * .118, Math.abs(f.rightPitch) * .118);
        reach.flare = Math.max(reach.flare, f.flare);
        reach.train = Math.max(reach.train, .85 * f.strideWidth ** 2);
        reach.recovery = Math.max(reach.recovery, Math.abs(f.recovery) * .74);
        reach.knee = Math.max(reach.knee, Math.abs(f.leadingKnee) * .14);
        reach.lift = Math.max(reach.lift, .46 * reach.sweep);
    }
    return reach;
}

/**
 * The formula skirt's forward offset is the sum of terms `coefficient(point) × term(frame)`. Each term
 * has its own translating joint, so a weight of `coefficient / garmentScale` applies it exactly. A
 * vertex keeps its three largest expected terms. The turned normals stay out: a translating joint cannot turn them.
 */
function skirtTerms([x, y, z]: Vec3, { hip, knee }: RigJoints, reach: ReturnType<typeof skirtReach>) {
    const drop = smooth(hip + .16, hip - .29, y);
    const face = smooth(-.12, .12, z) * 2 - 1;
    const span = Math.max(0, hip - .34 - y) * Math.max(-1, Math.min(1, z / .28));
    const terms: [JointName, number, number][] = [
        [x < 0 ? "skirt.sweep.L" : "skirt.sweep.R", drop * smooth(0, .15, Math.abs(x)), reach.sweep],
        [face >= 0 ? "skirt.front" : "skirt.back", drop * Math.abs(face), reach.flare],
        [span >= 0 ? "skirt.train.front" : "skirt.train.back", drop * Math.abs(span), reach.train],
        ["skirt.recovery", drop * -Math.min(0, span) * smooth(0, -.19, z), reach.recovery],
        ["skirt.knee", drop * smooth(hip - .26, knee + .09, y) * smooth(0, .24, z), reach.knee],
        [`skirt.lift.${x < 0 ? "L" : "R"}.${face >= 0 ? "front" : "back"}`, drop * smooth(0, .15, Math.abs(x)) * Math.abs(face), reach.lift],
    ];
    return terms.filter(([, c]) => c > 0).sort((a, b) => b[1] * b[2] - a[1] * a[2]);
}

function skirt(point: Vec3, joints: RigJoints, reach: ReturnType<typeof skirtReach>): Influence {
    const kept = skirtTerms(point, joints, reach).slice(0, 3);
    const weights: Influence = {};
    for (const [name, c] of kept) weights[name] = c / garmentScale;
    const total = kept.reduce((sum, [, c]) => sum + c / garmentScale, 0);
    if (total > 1) throw new Error(`skirt weights ${total} exceed one at ${point}`);
    return { root: 1 - total, ...weights };
}

/**
 * The largest offset, in model units over the look's frames, that a skirt vertex of this part loses by keeping
 * three terms. Zero for every other binding.
 */
export function droppedSkirtOffset(part: PackedPart, binding: RigMesh["binding"], joints: RigJoints) {
    if (binding !== "skirt") return 0;
    const reach = skirtReach(joints);
    let most = 0;
    for (let i = 0; i < part.projection.length; i++) {
        const point = [0, 1, 2].map(a => part.positions[3 * i + a]! / positionScale) as [number, number, number];
        for (const [, c, r] of skirtTerms(point, joints, reach).slice(3)) most = Math.max(most, c * r);
    }
    return most;
}

/** The running lean in the formula rig bends the torso between the coat fold and the neck. */
function lean(y: number, joints: RigJoints): Influence {
    const { hip, shoulder } = joints;
    const { coatFold } = rigBands(joints);
    const weight = y >= coatFold && y < shoulder + .14 ?
        smooth(coatFold, hip + .39, y) * (1 - smooth(shoulder - .07, shoulder + .14, y)) : 0;
    return { root: 1 - weight, spine: weight };
}

/** Joint weights of rest vertices by their rig binding, with skirt terms ranked over the look's frames. */
export function influences(joints: RigJoints) {
    const reach = skirtReach(joints);
    return (point: Vec3, binding: RigMesh["binding"]) => influence(point, binding, joints, reach);
}

/** Joint weights of one rest vertex, by its rig binding. The weights sum to one. */
export function influence(point: Vec3, binding: RigMesh["binding"], joints: RigJoints, reach = skirtReach(joints)): Influence {
    const [x, y] = point;
    const { hip, shoulder } = joints;
    const { knees, elbows } = rigBands(joints);
    const side = x < 0 ? "L" : "R";
    if (binding === "skirt") return skirt(point, joints, reach);
    if (formulaBindings.has(binding!)) return { root: 1 };
    if (binding === "bag" && y < hip + .24) {
        const weight = smooth(hip + .24, hip + .14, y);
        return { root: 1 - weight, bag: weight };
    }
    if (binding === "waves") {
        // The formula swings each lock by its side: blend the two hair joints across the part.
        const weight = smooth(shoulder + .14, shoulder - .32, y);
        const right = (Math.max(-1, Math.min(1, x / .15)) + 1) / 2;
        return { root: 1 - weight, "hair.L": weight * (1 - right), "hair.R": weight * right };
    }
    const { leg, arm } = limbWeights(point, binding, joints);
    if (leg) return limb(`thigh.${side}`, `shin.${side}`, leg, knees, y, binding === "boot");
    if (arm) return limb(`upperarm.${side}`, `forearm.${side}`, arm, elbows, y);
    return lean(y, joints);
}

/** The four strongest joints as glTF JOINTS_0 and WEIGHTS_0 bytes that sum to exactly 255. */
export function packInfluence(weights: Influence): { joints: [number, number, number, number]; weights: [number, number, number, number] } {
    const ranked = Object.entries(weights)
        .filter(([, w]) => w! > 1e-6)
        .sort((a, b) => b[1]! - a[1]! || jointNames.indexOf(a[0] as JointName) - jointNames.indexOf(b[0] as JointName))
        .slice(0, 4);
    if (!ranked.length) ranked.push(["root", 1]);
    const total = ranked.reduce((sum, [, w]) => sum + w!, 0);
    const bytes = ranked.map(([, w]) => Math.round(w! / total * 255));
    bytes[0]! += 255 - bytes.reduce((a, b) => a + b, 0);
    const joints = [0, 0, 0, 0] as [number, number, number, number];
    const out = [0, 0, 0, 0] as [number, number, number, number];
    ranked.forEach(([name], i) => { joints[i] = jointNames.indexOf(name as JointName); out[i] = bytes[i]!; });
    return { joints, weights: out };
}

/** The rig binding of a piece: a standard motion group by name, otherwise the cast row's piece table. */
export function pieceBinding(study: Study, piece: string): RigMesh["binding"] {
    if ((bindings as readonly string[]).includes(piece) || piece === "skirt") return piece as RigMesh["binding"];
    const spec = (study.pieces as Record<string, { binding: RigMesh["binding"] }>)[piece];
    if (!spec) throw new Error(`${study.key}: piece ${piece} has no binding in the cast table`);
    return spec.binding;
}

/**
 * The most a skirt part may lose by keeping three terms, in model units: 0.3 % of the rest height. Wayfarer's
 * petal wrap loses 0.0042 and the owner judged it the same as today. Chic's travel skirt loses 0.095.
 */
const skirtLossLimit = .01;

/** Whether a part keeps the formula rig: its motion needs more than the four joints a glTF vertex holds. */
export function keepsFormula(part: PackedPart, binding: RigMesh["binding"], joints: RigJoints) {
    return formulaBindings.has(binding!) || droppedSkirtOffset(part, binding, joints) > skirtLossLimit;
}

/**
 * JOINTS_0 and WEIGHTS_0 of a packed part at its rest positions. A part that keeps the formula rig carries root
 * weights and `formula`, which its file records so assembly leaves its piece to `poseKit`'s formula.
 */
export function weigh(part: PackedPart, binding: RigMesh["binding"], joints: RigJoints) {
    const formula = keepsFormula(part, binding, joints);
    const influence = formula ? () => ({ root: 1 }) : influences(joints);
    const n = part.projection.length;
    const indices = new Uint8Array(4 * n), weights = new Uint8Array(4 * n);
    for (let i = 0; i < n; i++) {
        const point = [0, 1, 2].map(a => part.positions[3 * i + a]! / positionScale) as [number, number, number];
        const packed = packInfluence(influence(point, binding));
        indices.set(packed.joints, 4 * i);
        weights.set(packed.weights, 4 * i);
    }
    return { joints: indices, weights, formula };
}
