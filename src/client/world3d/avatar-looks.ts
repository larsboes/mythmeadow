import type { MeshHandle } from "@dylanebert/shallot";
import type { Wardrobe } from "../../domain/characters";
import { gaitPose } from "../render/avatar/avatar-gait";
import { avatarModel } from "../render/avatar/avatar-models";
import { poseAvatar, type RigMesh, type RigPose } from "../render/avatar/avatar-rig";
import { poseKit } from "../render/avatar/avatar-skeleton";
import { partsSwitch } from "../render/avatar/avatar-parts-switch";
import type { SkinnedLook } from "./avatar-skinned";
import { loadLookTexture, readAvatarTexturePixels } from "../render/avatar/avatar-projection";
import { loadLookMeshes, rigJoints, signatureDyes, signatureFor, type SignatureMeshes } from "../render/avatar/avatar-signatures";
import { avatarShape, modelHeight, posedAvatarShape, type ColoredShape } from "./avatar-meshes";
import type { SceneKit } from "./scene-kit";

/** Standing height of a person in world units (one unit is one tile). */
export const avatarHeight = 0.9;

/**
 * Walk frames that get a prebuilt mesh. A stride shows the nearest one, and a run reuses the walk.
 * Each posed fitted look is about 50,000 vertices, so every extra frame costs memory on phones.
 */
export const avatarGaitFrames = [0, 2, 4, 6] as const;

export type LookMeshes = {
    readonly poses: Map<RigPose, MeshHandle>;
    walks?: true;
    /** Dev-only modular prototype (`?parts=1`): one GPU-skinned mesh replaces the walk frames. */
    skinned?: SkinnedLook;
    skinning?: true;
    /** Settles when the sources reach the build queue or fail to load. */
    loading?: Promise<void>;
};

/**
 * Posed meshes per fitted look, shared by players and villagers. A look loads its signature mesh and
 * builds the rest pose. A look that walks queues its walk frames. `buildNext` does one step per call:
 * reading a loaded detail image, building a rest pose, or building one walk frame, so a crossing that
 * brings several villagers into the scene never stacks their work in one frame. Looks stay cached.
 * With `detail`, the look samples its detail image once for all poses. The phone tier skips it.
 */
export function createAvatarLooks(kit: SceneKit, detail: boolean) {
    const looks = new Map<string, LookMeshes>();
    /** Loaded looks waiting for their image read or their rest pose. They go before walk frames. */
    const steps: (() => void)[] = [];
    const pending: (() => void)[] = [];

    function prepare(look: LookMeshes, appearance: number, style: Wardrobe, sources?: SignatureMeshes, wash?: ImageData) {
        const signature = signatureFor(appearance, style);
        const parts: RigMesh[] = avatarModel(appearance, style, sources);
        const joints = rigJoints(signature, style);
        const dyes = signatureDyes(signature, style, sources);
        const rest = poseAvatar(parts, "rest", joints);
        const scale = avatarHeight / (modelHeight(rest) || 1);
        const add = (pose: RigPose, shape: ColoredShape) => {
            const handle = kit.meshes.add({ name: `avatar ${appearance} ${pose}`, ...shape });
            look.poses.set(pose, handle);
        };
        const shape = avatarShape(rest, scale, dyes, wash);
        if (!look.poses.has("rest")) add("rest", shape);
        if (!look.walks) return;
        // One skinned mesh needs every part skinned: a part that keeps the formula rig keeps the frames below.
        const skinned = !parts.some(part => !("weights" in part));
        if (partsSwitch && skinned) {
            if (look.skinning) return;
            look.skinning = true;
            const frames = ["rest", ...avatarGaitFrames.map(frame => gaitPose("walk", frame))] as const;
            void import("./avatar-skinned")
                .then(({ skinnedLook }) => skinnedLook(kit.world, parts, joints, scale, dyes, wash, frames))
                .then(skinned => {
                    look.skinned = skinned;
                    console.info(`${signature}: GPU-skinned look, ${skinned.vertices} vertices, ${frames.length} rig frames`);
                })
                .catch((error: unknown) => console.warn("Skinned avatar unavailable:", error));
            return;
        }
        // The queue alone owns the paint and rig. The last walk step releases both.
        const { color } = shape;
        for (const frame of avatarGaitFrames) {
            const pose = gaitPose("walk", frame);
            pending.push(() => add(pose, posedAvatarShape(poseKit(parts, pose, joints), scale, color)));
        }
    }

    /** The meshes of one look. They fill in over the next frames. Pass `walks` for a seat that moves. */
    function lookFor(appearance: number, style: Wardrobe, walks = false) {
        const key = `${appearance} ${JSON.stringify(style)}`;
        let look = looks.get(key);
        if (look) {
            if (!walks || look.walks) return look;
            look.walks = true;
            // An in-flight rest build will see the promotion. Otherwise repaint once for the walk.
            if (!look.poses.has("rest")) return look;
        } else {
            look = { poses: new Map(), ...(walks && { walks }) };
            looks.set(key, look);
        }
        const signature = signatureFor(appearance, style);
        const ready = look;
        // A fitted look waits for its mesh and, where the tier draws it, for its detail image.
        const mesh = loadLookMeshes(signature, style);
        const image = detail ? loadLookTexture(signature, style, "mesh") : undefined;
        look.loading = Promise.all([mesh, image]).then(([sources, loaded]) => {
            steps.push(() => {
                const wash = loaded && readAvatarTexturePixels(loaded, "mesh");
                steps.push(() => prepare(ready, appearance, style, sources, wash));
            });
        }).catch((error: unknown) => {
            console.warn("3D avatar look unavailable:", error);
        });
        return look;
    }

    /** Do one queued step: an image read, a rest pose, or a walk frame. */
    function buildNext() {
        const step = steps.shift() ?? pending.shift();
        if (!step) return;
        try { step(); } catch (error) { console.warn("3D avatar look unavailable:", error); }
    }

    return {
        lookFor,
        buildNext,
        /** True when no loaded look waits for a step and no walk frame is queued. */
        idle: () => !steps.length && !pending.length,
    };
}

export type AvatarLooks = ReturnType<typeof createAvatarLooks>;
