/**
 * The shared skeleton of the modular characters (#32 prototype) and its pose per rig frame.
 *
 * Joints pitch about the X axis like the formula rig in avatar-rig.ts, so every joint needs only a rest
 * height. A frame's joint pose comes from the same `rigPose` scalars as the formula. `skinParts` applies
 * glTF linear blend skinning on the CPU with the matrices that Shallot's GPU skinning uses.
 * Skirt and bag joints only translate: they carry the formula's garment terms, scaled by `garmentScale`.
 */
import { armPose, poseAvatar, rigBands, rigPose, standardJoints, type RigJoints, type RigMesh, type RigPose } from "./avatar-rig";
import type { Vec3 } from "../mesh";
import { partsSwitch } from "./avatar-parts-switch";

/** Joint names in glTF node order. `.L` is the character's left, on negative X. */
export const jointNames = [
    "root", "spine", "thigh.L", "shin.L", "thigh.R", "shin.R",
    "upperarm.L", "forearm.L", "upperarm.R", "forearm.R", "hair.L", "hair.R",
    "bag", "skirt.sweep.L", "skirt.sweep.R", "skirt.front", "skirt.back",
    "skirt.train.front", "skirt.train.back", "skirt.recovery", "skirt.knee",
    "skirt.lift.L.front", "skirt.lift.L.back", "skirt.lift.R.front", "skirt.lift.R.back",
] as const;
export type JointName = typeof jointNames[number];

/**
 * Garment joints move this many times the formula term, so a weight of 1 / garmentScale applies the
 * term once. Several terms then fit in one vertex's weights next to the root.
 */
export const garmentScale = 4;

export type Joint = { name: JointName; parent?: JointName; head: Vec3 };

/** Rest joints from a recipe's rig joints. The spine bends where the running lean starts in the formula rig. */
export function skeleton(joints: RigJoints): Joint[] {
    const { hip, shoulder } = joints;
    const { knees, elbows } = rigBands(joints);
    const at = (y: number): Vec3 => [0, y, 0];
    const heads: Record<JointName, [JointName | undefined, number]> = {
        root: [undefined, 0], spine: ["root", hip + .15],
        "thigh.L": ["root", hip], "shin.L": ["thigh.L", knees[2]], "thigh.R": ["root", hip], "shin.R": ["thigh.R", knees[2]],
        "upperarm.L": ["root", shoulder], "forearm.L": ["upperarm.L", elbows[2]],
        "upperarm.R": ["root", shoulder], "forearm.R": ["upperarm.R", elbows[2]],
        "hair.L": ["root", shoulder], "hair.R": ["root", shoulder],
        bag: ["root", hip], "skirt.sweep.L": ["root", hip], "skirt.sweep.R": ["root", hip],
        "skirt.front": ["root", hip], "skirt.back": ["root", hip], "skirt.train.front": ["root", hip],
        "skirt.train.back": ["root", hip], "skirt.recovery": ["root", hip], "skirt.knee": ["root", hip],
        "skirt.lift.L.front": ["root", hip], "skirt.lift.L.back": ["root", hip],
        "skirt.lift.R.front": ["root", hip], "skirt.lift.R.back": ["root", hip],
    };
    return jointNames.map(name => {
        const [parent, y] = heads[name];
        return { name, ...(parent && { parent }), head: at(y) };
    });
}

/** A joint's motion in one frame: a pitch about its head and a translation in its parent's space. */
type JointMotion = { pitch: number; move: Vec3 };

/** Joint motions of one frame, from the formula rig's pose scalars. Rest is all zero. */
export function jointPose(pose: RigPose, joints: RigJoints): Record<JointName, JointMotion> {
    const still: JointMotion = { pitch: 0, move: [0, 0, 0] };
    const motions = Object.fromEntries(jointNames.map(name => [name, still])) as Record<JointName, JointMotion>;
    if (pose === "rest") return motions;
    const frame = rigPose(pose, joints);
    const { running, stance, left, right, leftPitch, rightPitch, swing } = frame;
    const z = (value: number): JointMotion => ({ pitch: 0, move: [0, 0, value * garmentScale] });
    for (const [side, stride, pitch, sign] of [["L", left, leftPitch, -1], ["R", right, rightPitch, 1]] as const) {
        motions[`thigh.${side}`] = { pitch, move: [0, stance ? 0 : stride.lift, 0] };
        motions[`shin.${side}`] = { pitch: stance ? 0 : -stride.knee, move: [0, 0, 0] };
        const arm = armPose(frame, stride, sign);
        motions[`upperarm.${side}`] = { pitch: arm.angle, move: [0, 0, 0] };
        motions[`forearm.${side}`] = { pitch: -arm.curl, move: [0, 0, 0] };
        motions[`hair.${side}`] = { pitch: (running ? .066 : 0) + swing * sign, move: [0, 0, 0] };
        motions[`skirt.sweep.${side}`] = z(-pitch * .118);
        // The formula lifts the hem on the side the sweep pushes it toward: the front when the thigh
        // swings forward, the back when it trails.
        motions[`skirt.lift.${side}.front`] = { pitch: 0, move: [0, .46 * Math.max(0, -pitch * .118) * garmentScale, 0] };
        motions[`skirt.lift.${side}.back`] = { pitch: 0, move: [0, .46 * Math.max(0, pitch * .118) * garmentScale, 0] };
    }
    motions.spine = { pitch: running ? .07 : 0, move: [0, 0, 0] };
    motions.bag = { pitch: 0, move: [0, 0, .012 + .15 * Math.max(0, -rightPitch)] };
    motions["skirt.front"] = z(frame.flare);
    motions["skirt.back"] = z(-frame.flare);
    motions["skirt.train.front"] = z(.85 * frame.strideWidth ** 2);
    motions["skirt.train.back"] = z(-.85 * frame.strideWidth ** 2);
    motions["skirt.recovery"] = z(-frame.recovery * .74);
    motions["skirt.knee"] = z(.14 * frame.leadingKnee);
    return motions;
}

/** Row-major 3×4 skin matrices, one per joint: the joint's global pose times its inverse bind. */
function skinMatrices(pose: RigPose, joints: RigJoints): Float64Array {
    const bones = skeleton(joints);
    const motions = jointPose(pose, joints);
    const globals = new Map<JointName, Float64Array>();
    const out = new Float64Array(12 * bones.length);
    bones.forEach(({ name, parent, head }, j) => {
        const { pitch, move } = motions[name];
        const c = Math.cos(pitch), s = Math.sin(pitch);
        // Local: translate to the head (plus the frame's move), pitch about X. Bind: undo the head.
        const local = new Float64Array([1, 0, 0, move[0], 0, c, -s, move[1], 0, s, c, move[2]]);
        const base = parent ? bones.find(b => b.name === parent)!.head : [0, 0, 0];
        for (let r = 0; r < 3; r++) local[4 * r + 3]! += head[r]! - base[r]!;
        const global = parent ? compose(globals.get(parent)!, local) : local;
        globals.set(name, global);
        const skin = compose(global, new Float64Array([1, 0, 0, -head[0], 0, 1, 0, -head[1], 0, 0, 1, -head[2]]));
        out.set(skin, 12 * j);
    });
    return out;
}

function compose(a: Float64Array, b: Float64Array) {
    const out = new Float64Array(12);
    for (let r = 0; r < 3; r++) {
        for (let col = 0; col < 4; col++) {
            out[4 * r + col] = a[4 * r]! * b[col]! + a[4 * r + 1]! * b[4 + col]! + a[4 * r + 2]! * b[8 + col]! + (col === 3 ? a[4 * r + 3]! : 0);
        }
    }
    return out;
}

/** A rig part with four glTF joints and normalized weights per vertex. */
export type SkinnedPart = RigMesh & { joints: Uint8Array; weights: Uint8Array };

/** Pose parts by linear blend skinning: each vertex takes the weighted sum of its joints' skin matrices. */
export function skinParts<T extends SkinnedPart>(parts: readonly T[], pose: RigPose, joints: RigJoints): T[] {
    if (pose === "rest") return [...parts];
    const matrices = skinMatrices(pose, joints);
    const m = new Float64Array(12);
    return parts.map(part => {
        const { vertices: rest, normals: restNormals, joints: index, weights } = part;
        const vertices = new Float64Array(rest.length);
        const normals = restNormals && new Float64Array(restNormals.length);
        for (let i = 0, o = 0; o < rest.length; i++, o += 3) {
            m.fill(0);
            for (let k = 0; k < 4; k++) {
                const w = weights[4 * i + k]! / 255;
                if (!w) continue;
                const at = 12 * index[4 * i + k]!;
                for (let e = 0; e < 12; e++) m[e]! += w * matrices[at + e]!;
            }
            const x = rest[o]!, y = rest[o + 1]!, z = rest[o + 2]!;
            for (let r = 0; r < 3; r++) vertices[o + r] = m[4 * r]! * x + m[4 * r + 1]! * y + m[4 * r + 2]! * z + m[4 * r + 3]!;
            if (!restNormals || !normals) continue;
            const nx = restNormals[o]!, ny = restNormals[o + 1]!, nz = restNormals[o + 2]!;
            // The blended matrix is near-orthonormal: transform the normal by it and renormalize, as the GPU does.
            const tx = m[0]! * nx + m[1]! * ny + m[2]! * nz, ty = m[4]! * nx + m[5]! * ny + m[6]! * nz, tz = m[8]! * nx + m[9]! * ny + m[10]! * nz;
            const length = Math.hypot(tx, ty, tz) || 1;
            normals[o] = tx / length; normals[o + 1] = ty / length; normals[o + 2] = tz / length;
        }
        return { ...part, vertices, normals };
    });
}

const skinned = (part: RigMesh): part is SkinnedPart => "weights" in part && "joints" in part;

/**
 * Pose a fitted kit: parts that carry skin weights by skinning, the others by the formula rig. A kit
 * without weights, which is every look outside the `?parts=1` prototype, takes `poseAvatar` unchanged.
 */
export function poseKit<T extends RigMesh>(parts: T[], pose: RigPose, joints = standardJoints): T[] {
    // Outside the dev switch no part has weights. The early return also lets a production build drop skinning.
    if (!partsSwitch || !parts.some(skinned)) return poseAvatar(parts, pose, joints) as T[];
    return parts.map(part => (skinned(part) ? skinParts([part], pose, joints) : poseAvatar([part], pose, joints))[0] as T);
}
