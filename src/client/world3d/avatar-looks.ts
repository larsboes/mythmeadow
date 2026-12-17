import type { MeshHandle } from "@dylanebert/shallot";
import type { Wardrobe } from "../../domain/characters";
import { gaitPose } from "../render/avatar/avatar-gait";
import { avatarModel } from "../render/avatar/avatar-models";
import { poseAvatar, type RigMesh, type RigPose } from "../render/avatar/avatar-rig";
import { loadLookTexture, readAvatarTexturePixels } from "../render/avatar/avatar-projection";
import { hasSignatureMesh, loadSignatureMesh, rigJoints, signatureDyes, signatureFor } from "../render/avatar/avatar-signatures";
import { avatarShape, modelHeight } from "./avatar-meshes";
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
    build?: (pose: RigPose) => MeshHandle;
    walks?: true;
};

/**
 * Posed meshes per fitted look, shared by players and villagers. A look loads its signature mesh and
 * builds the rest pose. A look that walks queues its walk frames. `buildNext` does one step per call:
 * reading a loaded detail image, building a rest pose, or building one walk frame, so a crossing that
 * brings several villagers into the scene never stacks their work in one frame. Looks stay cached.
 * With `detail`, a look also loads its detail image, which costs memory: the phone tier goes without.
 */
export function createAvatarLooks(kit: SceneKit, detail: boolean) {
    const looks = new Map<string, LookMeshes>();
    /** Loaded looks waiting for their image read or their rest pose. They go before walk frames. */
    const steps: (() => void)[] = [];
    const pending: [LookMeshes, RigPose][] = [];

    function queueWalk(look: LookMeshes) {
        for (const frame of avatarGaitFrames) pending.push([look, gaitPose("walk", frame)]);
    }

    function prepare(look: LookMeshes, appearance: number, style: Wardrobe, wash?: ImageData) {
        const signature = signatureFor(appearance, style);
        const parts: RigMesh[] = avatarModel(appearance, style);
        const joints = signature ? rigJoints(signature, style) : undefined;
        const dyes = signature ? signatureDyes(signature, style) : undefined;
        const rest = poseAvatar(parts, "rest", joints);
        const scale = avatarHeight / (modelHeight(rest) || 1);
        const add = (pose: RigPose, posed: RigMesh[]) => {
            const handle = kit.meshes.add({ name: `avatar ${appearance} ${pose}`, ...avatarShape(posed, scale, dyes, wash) });
            look.poses.set(pose, handle);
            return handle;
        };
        look.build = (pose) => add(pose, poseAvatar(parts, pose, joints));
        add("rest", rest);
        if (look.walks) queueWalk(look);
    }

    /** The meshes of one look. They fill in over the next frames. Pass `walks` for a seat that moves. */
    function lookFor(appearance: number, style: Wardrobe, walks = false) {
        const key = `${appearance} ${JSON.stringify(style)}`;
        let look = looks.get(key);
        if (look) {
            if (walks && !look.walks) {
                look.walks = true;
                if (look.build) queueWalk(look);
            }
            return look;
        }
        look = { poses: new Map(), ...(walks && { walks }) };
        looks.set(key, look);
        const signature = signatureFor(appearance, style);
        const ready = look;
        if (!signature) {
            prepare(look, appearance, style);
            return look;
        }
        // A fitted look waits for its mesh and, where the tier draws it, for its detail image.
        const mesh = hasSignatureMesh(signature, style) ? undefined : loadSignatureMesh(signature, style);
        const image = detail ? loadLookTexture(signature, style) : undefined;
        Promise.all([mesh, image]).then(([, loaded]) => steps.push(() => {
            const wash = loaded && readAvatarTexturePixels(loaded);
            steps.push(() => prepare(ready, appearance, style, wash));
        })).catch((error: unknown) => {
            console.warn("3D avatar look unavailable:", error);
        });
        return look;
    }

    /** Do one queued step: an image read, a rest pose, or a walk frame. */
    function buildNext() {
        const step = steps.shift();
        if (step) {
            try { step(); } catch (error) { console.warn("3D avatar look unavailable:", error); }
            return;
        }
        const next = pending.shift();
        if (next && !next[0].poses.has(next[1])) next[0].build?.(next[1]);
    }

    return {
        lookFor,
        buildNext,
        /** True when no loaded look waits for a step and no walk frame is queued. */
        idle: () => !steps.length && !pending.length,
    };
}

export type AvatarLooks = ReturnType<typeof createAvatarLooks>;
