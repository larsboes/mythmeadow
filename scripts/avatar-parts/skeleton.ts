/**
 * One skeleton for every modular character (#32) and the skin weights of a fitted part.
 *
 * Every joint pitches about the X axis like the formula rig in avatar-rig.ts, so a joint needs only a
 * height. Weights come from the same bands as the formula rig: `limbWeights` for how far a point follows
 * its limb, and `rigBands` for where the lower limb takes over. Skirt and bag formulas have no exact
 * skeletal form. Their weights here are provisional until the motion comparison judges them.
 */
import { limbWeights, rigBands, type RigJoints, type RigMesh } from "../../src/client/render/avatar/avatar-rig";
import { smooth, type Vec3 } from "../../src/client/render/mesh";

/** Joint names in glTF node order. `.L` is the character's left, on negative X. */
export const jointNames = [
    "root", "spine", "thigh.L", "shin.L", "thigh.R", "shin.R",
    "upperarm.L", "forearm.L", "upperarm.R", "forearm.R", "hair.L", "hair.R",
] as const;
export type JointName = typeof jointNames[number];

export type Joint = { name: JointName; parent?: JointName; head: Vec3 };

/** Rest joints from a recipe's rig joints. The spine bends where the running lean starts in the formula rig. */
export function skeleton(joints: RigJoints): Joint[] {
    const { hip, shoulder } = joints;
    const { knees, elbows } = rigBands(joints);
    const at = (y: number): Vec3 => [0, y, 0];
    return [
        { name: "root", head: at(0) },
        { name: "spine", parent: "root", head: at(hip + .15) },
        ...(["L", "R"] as const).flatMap(side => [
            { name: `thigh.${side}`, parent: "root", head: at(hip) },
            { name: `shin.${side}`, parent: `thigh.${side}`, head: at(knees[2]) },
        ] as const),
        ...(["L", "R"] as const).flatMap(side => [
            { name: `upperarm.${side}`, parent: "root", head: at(shoulder) },
            { name: `forearm.${side}`, parent: `upperarm.${side}`, head: at(elbows[2]) },
        ] as const),
        { name: "hair.L", parent: "root", head: at(shoulder) },
        { name: "hair.R", parent: "root", head: at(shoulder) },
    ];
}

type Influence = Partial<Record<JointName, number>>;

/** Split a limb weight between its upper and lower joint across the formula rig's bend band. */
function limb(upper: JointName, lower: JointName, weight: number, band: readonly [number, number, number], y: number, rigid = false): Influence {
    const upperShare = rigid ? 0 : smooth(band[0], band[1], y);
    return { root: 1 - weight, [upper]: weight * upperShare, [lower]: weight * (1 - upperShare) };
}

/** Joint weights of one rest vertex, by its rig binding. The weights sum to one. */
export function influence(point: Vec3, binding: RigMesh["binding"], joints: RigJoints): Influence {
    const [x, y] = point;
    const { hip, shoulder } = joints;
    const { knees, elbows, coatFold } = rigBands(joints);
    const side = x < 0 ? "L" : "R";
    const { leg, arm } = limbWeights(point, binding, joints);
    if (leg) return limb(`thigh.${side}`, `shin.${side}`, leg, knees, y, binding === "boot");
    if (arm) return limb(`upperarm.${side}`, `forearm.${side}`, arm, elbows, y);
    switch (binding) {
        case "waves": {
            // The formula swings each lock by its side: blend the two hair joints across the part.
            const weight = smooth(shoulder + .14, shoulder - .32, y);
            const right = (Math.max(-1, Math.min(1, x / .15)) + 1) / 2;
            return { root: 1 - weight, "hair.L": weight * (1 - right), "hair.R": weight * right };
        }
        case "skirt": {
            // Provisional: the hem follows the thigh on its side, fading in below the belt.
            const drop = smooth(hip + .16, hip - .29, y) * .5;
            const right = smooth(-.12, .12, x);
            return { root: 1 - drop, "thigh.L": drop * (1 - right), "thigh.R": drop * right };
        }
        case "bag":
            return { root: 1 };
        default: {
            if (binding === "coat") throw new Error("A coat needs its own joints; not in the prototype set");
            // The running lean in the formula rig bends the torso between the coat fold and the neck.
            const lean = y >= coatFold && y < shoulder + .14 ?
                smooth(coatFold, hip + .39, y) * (1 - smooth(shoulder - .07, shoulder + .14, y)) : 0;
            return { root: 1 - lean, spine: lean };
        }
    }
}

/** The four strongest joints as glTF JOINTS_0 and WEIGHTS_0 bytes that sum to exactly 255. */
export function packInfluence(weights: Influence): { joints: [number, number, number, number]; weights: [number, number, number, number] } {
    const ranked = Object.entries(weights)
        .filter(([, w]) => w! > 1e-6)
        .sort((a, b) => b[1]! - a[1]! || jointNames.indexOf(a[0] as JointName) - jointNames.indexOf(b[0] as JointName))
        .slice(0, 4);
    const total = ranked.reduce((sum, [, w]) => sum + w!, 0);
    const bytes = ranked.map(([, w]) => Math.round(w! / total * 255));
    bytes[0]! += 255 - bytes.reduce((a, b) => a + b, 0);
    const joints = [0, 0, 0, 0] as [number, number, number, number];
    const out = [0, 0, 0, 0] as [number, number, number, number];
    ranked.forEach(([name], i) => { joints[i] = jointNames.indexOf(name as JointName); out[i] = bytes[i]!; });
    return { joints, weights: out };
}
