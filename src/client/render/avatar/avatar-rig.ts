import { gaitFrames, strideAt, type GaitPose } from "./avatar-gait";
import type { Mesh, Vec3 } from "../mesh";

export type RigPose = "rest" | "poised" | "heroic" | GaitPose;

/** Rest-pose joint heights in model units, soles at 0. Every weight band and pivot is an offset from one of these. */
export type RigJoints = { readonly hip: number; readonly knee: number; readonly shoulder: number; readonly elbow: number };
export const standardJoints: RigJoints = { hip: 1.49, knee: .85, shoulder: 2.51, elbow: 2.04 };

type Joint = { y: number; flex: number; angle: number; bend: readonly [from: number, to: number, pivot: number] };

function smooth(from: number, to: number, value: number) {
    const amount = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return amount * amount * (3 - 2 * amount);
}

function rotatePitch([x, y, z]: Vec3, radians: number, pivot: number): Vec3 {
    const height = y - pivot;
    const c = Math.cos(radians), s = Math.sin(radians);
    return [x, pivot + height * c - z * s, height * s + z * c];
}

function blend(a: Vec3, b: Vec3, ratio: number): Vec3 {
    return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio, a[2] + (b[2] - a[2]) * ratio];
}

function deform(point: Vec3, joint: Joint, weight: number, normal?: Vec3) {
    if (!weight) return normal ?? point;
    const [from, to, pivot] = joint.bend;
    const flex = smooth(from, to, point[1]);
    const fired = rotatePitch(normal ?? point, joint.flex * (1 - flex), normal ? 0 : pivot);
    const rotated = rotatePitch(fired, joint.angle, normal ? 0 : joint.y);
    return blend(normal ?? point, rotated, weight);
}

/** Share one pose deformation between the fitted mesh and its contact points. */
export function avatarPoseTransform(pose: RigPose, joints = standardJoints): (point: Vec3, normal?: Vec3) => Vec3 {
    if (pose === "rest") return (point, normal) => normal ?? point;
    const { hip, knee, shoulder, elbow } = joints;
    const running = pose.startsWith("run");
    const stance = pose === "poised" || pose === "heroic";
    const phase = stance ? 0 : Number(pose.slice(-1)) / gaitFrames.length;
    // The heel swings on a radius from the hip to the ground.
    const left = strideAt(phase, -1, running, hip - .05), right = strideAt(phase, 1, running, hip - .05);
    const knees = [knee - .26, knee + .22, knee + .10] as const;
    const elbows = [elbow - .43, elbow + .05, elbow - .07] as const;
    return (point, normal) => {
        const [x, y] = point;
        const side = x < 0 ? -1 : 1;
        const stride = side < 0 ? left : right;
        // Below the knee every shoe vertex follows its leg rigidly; a wide ramp there stretched the
        // inner half of each shoe. Only a skirt seam on the midline stays put. The hips keep the wide ramp.
        const split = smooth(.02, .05, Math.abs(x));
        const sideWeight = split + (smooth(.02, .14, Math.abs(x)) - split) * smooth(knee - .25, knee + .10, y);
        const legWeight = (1 - smooth(hip - .34, hip + .12, y)) * sideWeight;
        const armWeight = smooth(.30, .48, Math.abs(x)) * smooth(elbow - .54, elbow - .14, y) *
            (1 - smooth(shoulder - .15, shoulder + .15, y));
        if (legWeight) {
            const leg = deform(point, { y: hip, angle: stance ? .045 * side : stride.pitch,
                flex: stance ? 0 : stride.knee, bend: knees }, legWeight, normal);
            return stance || normal ? leg : [leg[0], leg[1] + stride.lift * legWeight, leg[2]];
        }
        if (armWeight) {
            return deform(point, { y: shoulder, angle: stance ? (pose === "heroic" ? .44 : .22) * side : -stride.armDrive * .70,
                flex: stance ? .15 : (running ? .42 : .17) + Math.max(0, -stride.armDrive) * .38, bend: elbows }, armWeight, normal);
        }
        if (y >= hip + .12 && y < shoulder + .14 && running) {
            return deform(point, { y: hip + .15, angle: .07, flex: 0, bend: knees },
                smooth(hip + .12, hip + .39, y) * (1 - smooth(shoulder - .07, shoulder + .14, y)), normal);
        }
        return normal ?? point;
    };
}

/**
 * Fitted landmarks live in the same normalized coordinates as the body and
 * wardrobe meshes. Smooth weights at the cuffs, hips, and knees keep the
 * clothing attached while the limbs bend. UV projection stays in rest space.
 */
export function poseAvatar(parts: Mesh[], pose: RigPose, joints = standardJoints): Mesh[] {
    if (pose === "rest") return parts;
    const transform = avatarPoseTransform(pose, joints);
    return parts.map((mesh) => {
        return {
            ...mesh,
            vertices: mesh.vertices.map((vertex) => transform(vertex)),
            normals: mesh.normals?.map((normal, i) => {
                const result = transform(mesh.vertices[i]!, normal);
                const length = Math.hypot(...result) || 1;
                return [result[0] / length, result[1] / length, result[2] / length];
            }),
            textureVertices: mesh.paintMasks ? mesh.textureVertices ?? mesh.vertices : mesh.textureVertices,
        };
    });
}
