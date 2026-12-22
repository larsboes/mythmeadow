/**
 * One GPU-skinned mesh per look for the modular prototype (#32, dev only behind `?parts=1`).
 *
 * The look's rest pose is painted exactly like today's prebuilt meshes (`avatarShape`: dyes, detail
 * wash, face orientation), then written as an in-memory glTF over the shared skeleton and loaded with
 * Shallot's glTF skinning. Each frame of the clip holds the joint pose of one rig frame. A seat spawns
 * its own instance and poses it by frame index, so walking builds no new meshes.
 */
import { eulerToQuat, type World } from "@dylanebert/shallot";
import { loadGltfScene, poseGltfScene, spawnGltfScene, type Gltf, type GltfAnimation, type GltfSceneInstance } from "@dylanebert/shallot/gltf";
import type { AvatarDyes } from "../render/avatar/avatar-signatures";
import type { RigJoints, RigMesh, RigPose } from "../render/avatar/avatar-rig";
import { jointPose, skeleton } from "../render/avatar/avatar-skeleton";
import { writeGlb } from "../render/avatar/avatar-glb";
import { avatarShape } from "./avatar-meshes";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/** A registered skinned look. `spawn` gives a seat its own instance; callers need no static import of this module. */
export type SkinnedLook = {
    readonly gltf: Gltf; readonly animation: GltfAnimation; readonly frames: readonly RigPose[]; readonly vertices: number;
    readonly spawn: () => SkinnedSeat;
};

/** A clip with one STEP key per rig frame: each joint's rotation and translation at frame index `i`. */
export function gaitClip(joints: RigJoints, frames: readonly RigPose[]): GltfAnimation {
    const bones = skeleton(joints);
    const poses = frames.map(pose => jointPose(pose, joints));
    const input = Float32Array.from(frames, (_, i) => i);
    const channels: GltfAnimation["channels"] = [];
    const samplers: GltfAnimation["samplers"] = [];
    bones.forEach(({ name, parent, head }, j) => {
        const base = parent ? bones.find(b => b.name === parent)!.head : [0, 0, 0];
        const rotation = new Float32Array(4 * frames.length), translation = new Float32Array(3 * frames.length);
        poses.forEach((motions, f) => {
            const { pitch, move } = motions[name];
            rotation.set([Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)], 4 * f);
            translation.set([0, 1, 2].map(a => head[a]! - base[a]! + move[a]!), 3 * f);
        });
        // Node 0 is the mesh; joint j is node j + 1.
        channels.push({ sampler: samplers.length, node: j + 1, path: "rotation" });
        samplers.push({ input, output: rotation, interpolation: "STEP" });
        channels.push({ sampler: samplers.length, node: j + 1, path: "translation" });
        samplers.push({ input, output: translation, interpolation: "STEP" });
    });
    return { name: "rig frames", channels, samplers };
}

type Weighted = RigMesh & { joints?: Uint8Array; weights?: Uint8Array };

/** Build and register the skinned mesh of one look's rest parts. Parts without weights stay on the root. */
export async function skinnedLook(world: World, parts: readonly Weighted[], joints: RigJoints, scale: number,
    dyes: AvatarDyes | undefined, wash: ImageData | undefined, frames: readonly RigPose[]): Promise<SkinnedLook> {
    const shape = avatarShape(parts, 1, dyes, wash);
    const count = shape.vertices.length / FLOATS_PER_VERTEX;
    const positions = new Float32Array(3 * count), normals = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) {
        positions.set(shape.vertices.subarray(i * FLOATS_PER_VERTEX, i * FLOATS_PER_VERTEX + 3), 3 * i);
        normals.set(shape.vertices.subarray(i * FLOATS_PER_VERTEX + 4, i * FLOATS_PER_VERTEX + 7), 3 * i);
    }
    const jointBytes = new Uint8Array(4 * count), weightBytes = new Uint8Array(4 * count);
    let at = 0;
    for (const part of parts) {
        const n = part.vertices.length / 3;
        if (part.joints && part.weights) {
            jointBytes.set(part.joints, 4 * at);
            weightBytes.set(part.weights, 4 * at);
        } else {
            for (let i = 0; i < n; i++) weightBytes[4 * (at + i)] = 255;
        }
        at += n;
    }
    const glb = writeGlb({
        name: "avatar", scale, material: { roughness: .7, metallic: 0 }, indices: shape.indices,
        attributes: {
            POSITION: { data: positions, type: "VEC3" }, NORMAL: { data: normals, type: "VEC3" },
            COLOR_0: { data: shape.color, type: "VEC4" },
            JOINTS_0: { data: jointBytes, type: "VEC4" }, WEIGHTS_0: { data: weightBytes, type: "VEC4", normalized: true },
        },
    }, skeleton(joints));
    const url = URL.createObjectURL(new Blob([glb as Uint8Array<ArrayBuffer>], { type: "model/gltf-binary" }));
    try {
        const look: SkinnedLook = { gltf: await loadGltfScene(world, url), animation: gaitClip(joints, frames), frames,
            vertices: count, spawn: () => skinnedSeat(world, look) };
        return look;
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** One seat's skinned instance. `place` moves and poses it; it writes only when the frame or placement changes. */
function skinnedSeat(world: World, look: SkinnedLook) {
    const instance: GltfSceneInstance = spawnGltfScene(world, look.gltf);
    let last = "";
    return {
        look,
        place(feet: readonly [number, number, number], yaw: number, pose: RigPose) {
            const frame = Math.max(0, look.frames.indexOf(pose));
            const key = `${feet.join()},${yaw},${frame}`;
            if (key === last) return;
            last = key;
            instance.transforms[0]!.set([...feet, ...eulerToQuat(0, yaw, 0), 1, 1, 1]);
            poseGltfScene(world, instance, look.animation, frame);
        },
        destroy() {
            for (const eid of instance.entities) world.destroy(eid);
        },
    };
}
type SkinnedSeat = ReturnType<typeof skinnedSeat>;
