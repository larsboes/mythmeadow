import { gaitFrames, strideAt, type GaitPose } from "./avatar-gait";
import { smooth, type Mesh, type Vec3 } from "../mesh";

export type RigPose = "rest" | "poised" | "heroic" | GaitPose;

/** Rest-pose joint heights in model units, soles at 0. Every weight band and pivot is an offset from one of these. */
export type RigJoints = { readonly hip: number; readonly knee: number; readonly shoulder: number; readonly elbow: number };
export const standardJoints: RigJoints = { hip: 1.49, knee: .85, shoulder: 2.51, elbow: 2.04 };

/** Motion groups emitted by the offline model generator. */
export const bindings = ["body", "arm", "leg", "boot"] as const;
/** A fitted piece names its moving region. Older one-piece meshes use spatial weights. */
export type RigMesh = Mesh & { binding?: typeof bindings[number] | "skirt" | "coat" | "waves" | "bag" };

type Joint = { y: number; flex: number; angle: number; bend: readonly [from: number, to: number, pivot: number] };

function rotatePitch([x, y, z]: Vec3, radians: number, pivot: number): Vec3 {
    const height = y - pivot;
    const c = Math.cos(radians), s = Math.sin(radians);
    return [x, pivot + height * c - z * s, height * s + z * c];
}

function blend(a: Vec3, b: Vec3, ratio: number): Vec3 {
    return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio, a[2] + (b[2] - a[2]) * ratio];
}

function deform(point: Vec3, joint: Joint, weight: number, normal?: Vec3, rigid = false) {
    if (!weight) return normal ?? point;
    const [from, to, pivot] = joint.bend;
    const flex = rigid ? 0 : smooth(from, to, point[1]);
    const fired = rotatePitch(normal ?? point, joint.flex * (1 - flex), normal ? 0 : pivot);
    const rotated = rotatePitch(fired, joint.angle, normal ? 0 : joint.y);
    return blend(normal ?? point, rotated, weight);
}

/**
 * Bend bands of the rig, from the rest joints: each `[from, to, pivot]` blends the lower limb's flex
 * in over `from..to` around `pivot`. `coatFold` is the height where a coat's lower front starts to swing.
 * The modular skeleton (scripts/avatar-parts) places its knee and elbow joints at these pivots.
 */
export function rigBands({ hip, knee, elbow }: RigJoints) {
    return {
        knees: [knee - .26, knee + .22, knee + .10] as const,
        elbows: [elbow - .43, elbow + .05, elbow - .07] as const,
        coatFold: hip + .12,
    };
}

/** How far a rest point follows its leg and its arm, by binding. Only one of the two is nonzero on a fitted piece. */
export function limbWeights([x, y]: Vec3, binding: RigMesh["binding"], { hip, knee, shoulder, elbow }: RigJoints) {
    // Legacy looks blend across the midline for skirt seams. Narrow the blend below the knee.
    const split = smooth(.02, .05, Math.abs(x));
    const sideWeight = split + (smooth(.02, .14, Math.abs(x)) - split) * smooth(knee - .25, knee + .10, y);
    // A separate trouser leg has no skirt seam. Its whole cross-section must
    // follow the knee until the two legs meet at the hip.
    const legMask = binding === "leg" ? 1 - (1 - sideWeight) * smooth(hip - .32, hip, y) : sideWeight;
    const leg = !binding || binding === "leg" ?
        (1 - smooth(hip - .34, hip + .12, y)) * legMask : Number(binding === "boot");
    const armMask = binding ? Number(binding === "arm") :
        smooth(.30, .48, Math.abs(x)) * smooth(elbow - .54, elbow - .14, y);
    return { leg, arm: armMask * (1 - smooth(shoulder - .15, shoulder + .15, y)) };
}

/**
 * The pose scalars of one non-rest frame: stride per side, thigh pitch, garment terms and the hair swing.
 * The formula rig below and the modular skeleton (avatar-skeleton.ts) both read them.
 */
export function rigPose(pose: Exclude<RigPose, "rest">, { hip }: RigJoints) {
    const running = pose.startsWith("run");
    const stance = pose === "poised" || pose === "heroic";
    const phase = stance ? 0 : Number(pose.slice(-1)) / gaitFrames.length;
    // The heel swings on a radius from the hip to the ground.
    const left = strideAt(phase, -1, running, hip - .05), right = strideAt(phase, 1, running, hip - .05);
    // Share the thigh angle across each leg, the garment and its fittings.
    const leftPitch = stance ? -.045 : left.pitch + left.knee * .5;
    const rightPitch = stance ? .045 : right.pitch + right.knee * .5;
    // The hem only needs extra room while the flexed calf trails the hips.
    const returning = left.knee < right.knee ? left : right;
    // The short coat rides over the rising thigh, then settles as the boot lands.
    const coatPitch = (stride: typeof left) => stance ? 0 : stride.knee * smooth(.48, 0, stride.pitch) * .5;
    return {
        running, stance, heroic: pose === "heroic", left, right, leftPitch, rightPitch,
        flare: Math.max(Math.abs(leftPitch), Math.abs(rightPitch)) * .144,
        recovery: -returning.knee * smooth(-.25, .48, returning.pitch),
        strideWidth: stance ? 0 : Math.abs(left.pitch),
        leadingKnee: -returning.knee * smooth(.05, -.47, returning.pitch),
        leftCoat: coatPitch(left), rightCoat: coatPitch(right),
        swing: stance ? 0 : (running ? .085 : .038) * Math.sin(phase * 2 * Math.PI - .7),
    };
}

/** Arm pitch at the shoulder and fitted elbow flex for one side of a pose. */
export function armPose({ stance, heroic, running }: ReturnType<typeof rigPose>, stride: ReturnType<typeof strideAt>, side: number) {
    const curl = stance ? .15 : (running ? .42 : .17) + Math.max(0, -stride.armDrive) * .38;
    return { angle: stance ? (heroic ? .44 : .22) * side : -stride.armDrive * .70, curl };
}

/** Share one pose deformation between the fitted mesh and its contact points. */
export function avatarPoseTransform(pose: RigPose, joints = standardJoints): (point: Vec3, normal?: Vec3, binding?: RigMesh["binding"]) => Vec3 {
    if (pose === "rest") return (point, normal) => normal ?? point;
    const { hip, knee, shoulder } = joints;
    const { knees, elbows, coatFold } = rigBands(joints);
    const frame = rigPose(pose, joints);
    const { running, stance, left, right, leftPitch, rightPitch, flare, recovery, strideWidth, leadingKnee, leftCoat, rightCoat, swing } = frame;
    return (point, normal, binding) => {
        const [x, y] = point;
        const side = x < 0 ? -1 : 1;
        const stride = side < 0 ? left : right;
        const pitch = side < 0 ? leftPitch : rightPitch;
        if (binding === "bag" && y < hip + .24) {
            // The right hip carries the bag forward with the pleats. Keep
            // the pouch rigid and take up the movement in the lower strap.
            const advance = Math.max(0, -rightPitch);
            if (normal) return normal;
            return [x, y, point[2] + (.012 + .15 * advance) * smooth(hip + .24, hip + .14, y)];
        }
        if (binding === "coat" && y < coatFold) {
            // Blend across the placket, not across the rear vent. The belt and lapels
            // above the fold follow the same torso lean as the scarf.
            const across = smooth(-.16, .16, x);
            const angle = leftCoat + (rightCoat - leftCoat) * across;
            const weight = smooth(coatFold, hip - .08, y) * smooth(-.04, .16, point[2]);
            if (!weight || !angle) return normal ?? point;
            return rotatePitch(normal ?? point, angle * weight, normal ? 0 : coatFold);
        }
        if (binding === "skirt") {
            // A continuous hem spans both thighs. Follow the leading knee on the
            // front and the trailing knee on the back, fading to zero at the belt.
            const drop = smooth(hip + .16, hip - .29, y);
            const face = smooth(-.12, .12, point[2]) * 2 - 1;
            // Below the knee the calf sweeps farther than the thigh. Give the
            // long skirt room on both sides as the feet separate.
            const reach = Math.max(0, hip - .34 - y);
            const train = reach * (.85 * strideWidth ** 2 + recovery * .74 * smooth(0, -.19, point[2]));
            // The bent knee lifts the front just before heel strike.
            const kneeLift = leadingKnee * smooth(hip - .26, knee + .09, y) * smooth(0, .24, point[2]);
            const spread = face * flare + train * Math.max(-1, Math.min(1, point[2] / .28)) + .14 * kneeLift;
            const sweep = -pitch * .118 * smooth(0, .15, Math.abs(x));
            if (normal) return rotatePitch(normal, drop * (sweep + spread) * -.84, 0);
            return [x, y + drop * Math.max(0, face * sweep) * .46, point[2] + drop * (sweep + spread)];
        }
        if (binding === "waves") {
            // Roots move with the head. Only the free ends trail the stride.
            const weight = smooth(shoulder + .14, shoulder - .32, y);
            const fall = (running ? .066 : 0) + swing * Math.max(-1, Math.min(1, x / .15));
            return blend(normal ?? point, rotatePitch(normal ?? point, fall, normal ? 0 : shoulder), weight);
        }
        const { leg: legWeight, arm: armWeight } = limbWeights(point, binding, joints);
        if (legWeight) {
            // The fitted knee bends back (+Z is forward); compensate at the hip on the swing
            // so the thigh leads the boot. Keep the legacy silhouettes' baked gait unchanged.
            const bend = stance ? 0 : stride.knee;
            const angle = binding || stance ? pitch : stride.pitch;
            const leg = deform(point, { y: hip, angle, flex: binding ? -bend : bend, bend: knees },
                legWeight, normal, binding === "boot");
            return stance || normal ? leg : [leg[0], leg[1] + stride.lift * legWeight, leg[2]];
        }
        if (armWeight) {
            const { angle, curl } = armPose(frame, stride, side);
            return deform(point, { y: shoulder, angle, flex: binding ? -curl : curl, bend: elbows }, armWeight, normal);
        }
        if (y >= coatFold && y < shoulder + .14 && running) {
            return deform(point, { y: hip + .15, angle: .07, flex: 0, bend: knees },
                smooth(coatFold, hip + .39, y) * (1 - smooth(shoulder - .07, shoulder + .14, y)), normal);
        }
        return normal ?? point;
    };
}

/**
 * Fitted landmarks live in the same normalized coordinates as the body and
 * wardrobe meshes. Smooth weights at the cuffs, hips, and knees keep the
 * clothing attached while the limbs bend. UV projection stays in rest space.
 */
export function poseAvatar(parts: RigMesh[], pose: RigPose, joints = standardJoints): RigMesh[] {
    if (pose === "rest") return parts;
    const transform = avatarPoseTransform(pose, joints);
    // The transform reads its inputs and never keeps them, so two scratch tuples serve every vertex.
    const point: [number, number, number] = [0, 0, 0];
    const normal: [number, number, number] = [0, 0, 0];
    return parts.map((mesh) => {
        const { vertices: rest, normals: restNormals, binding } = mesh;
        const vertices = new Float64Array(rest.length);
        const normals = restNormals && new Float64Array(restNormals.length);
        for (let o = 0; o < rest.length; o += 3) {
            point[0] = rest[o]!; point[1] = rest[o + 1]!; point[2] = rest[o + 2]!;
            const moved = transform(point, undefined, binding);
            vertices[o] = moved[0]; vertices[o + 1] = moved[1]; vertices[o + 2] = moved[2];
            if (!restNormals || !normals) continue;
            normal[0] = restNormals[o]!; normal[1] = restNormals[o + 1]!; normal[2] = restNormals[o + 2]!;
            const turned = transform(point, normal, binding);
            const length = Math.hypot(...turned) || 1;
            normals[o] = turned[0] / length; normals[o + 1] = turned[1] / length; normals[o + 2] = turned[2] / length;
        }
        return { ...mesh, vertices, normals };
    });
}
