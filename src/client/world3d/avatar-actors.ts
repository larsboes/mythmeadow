import { eulerToQuat, type MeshHandle, MeshInstance, Transform } from "@dylanebert/shallot";
import type { Wardrobe } from "../../domain/characters";
import { gaitFrame, gaitPose } from "../render/avatar/avatar-gait";
import { avatarModel } from "../render/avatar/avatar-models";
import { poseAvatar, type RigMesh, type RigPose } from "../render/avatar/avatar-rig";
import { hasSignatureMesh, loadSignatureMesh, rigJoints, signatureDyes, signatureFor } from "../render/avatar/avatar-signatures";
import { avatarHeading, avatarLift, avatarPosition, avatarStrideActive, avatarStridePhase, type AvatarTrack } from "../render/scene/avatar-motion";
import { LEVEL_HEIGHT } from "../render/scene/projection";
import { avatarShape, modelHeight } from "./avatar-meshes";
import type { SceneKit } from "./scene-kit";
import { LEVEL_RISE } from "./terrain-mesh";

/** Standing height of a player in world units (one unit is one tile). */
export const avatarHeight = 0.9;

/**
 * Walk frames that get a prebuilt mesh. A stride shows the nearest one, and a run reuses the walk.
 * Each posed fitted look is about 50,000 vertices, so every extra frame costs memory on phones.
 */
export const avatarGaitFrames = [0, 2, 4, 6] as const;

const headingYaw = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;
const white = { color: [1, 1, 1, 1] as const, roughness: 0.7 };

type LookMeshes = {
    readonly poses: Map<RigPose, MeshHandle>;
    build?: { readonly parts: RigMesh[]; readonly pose: (pose: RigPose) => MeshHandle };
};

/**
 * Draw every seat with its fitted look. A look loads its signature mesh, builds the rest pose, then
 * one walk frame per call to `sync` so a new player never stalls a frame for long. Looks stay cached.
 */
export function createAvatarActors(kit: SceneKit) {
    const looks = new Map<string, LookMeshes>();
    const actors = new Map<number, number>();
    const pending: [LookMeshes, RigPose][] = [];
    const transforms = kit.world.storage(Transform);
    const instances = kit.world.storage(MeshInstance);

    function prepare(look: LookMeshes, appearance: number, style: Wardrobe) {
        const signature = signatureFor(appearance, style);
        const parts = avatarModel(appearance, style);
        const joints = signature ? rigJoints(signature, style) : undefined;
        const dyes = signature ? signatureDyes(signature, style) : undefined;
        const rest = poseAvatar(parts, "rest", joints);
        const scale = avatarHeight / (modelHeight(rest) || 1);
        const add = (pose: RigPose, posed: RigMesh[]) => {
            const handle = kit.meshes.add({ name: `avatar ${appearance} ${pose}`, ...avatarShape(posed, scale, dyes) });
            look.poses.set(pose, handle);
            return handle;
        };
        look.build = { parts, pose: (pose) => add(pose, poseAvatar(parts, pose, joints)) };
        add("rest", rest);
        for (const frame of avatarGaitFrames) pending.push([look, gaitPose("walk", frame)]);
    }

    function lookFor(appearance: number, style: Wardrobe) {
        const key = `${appearance} ${JSON.stringify(style)}`;
        let look = looks.get(key);
        if (look) return look;
        look = { poses: new Map() };
        looks.set(key, look);
        const signature = signatureFor(appearance, style);
        const ready = look;
        if (signature && !hasSignatureMesh(signature)) {
            loadSignatureMesh(signature).then(() => prepare(ready, appearance, style)).catch((error: unknown) => {
                console.warn("3D avatar look unavailable:", error);
            });
        } else prepare(look, appearance, style);
        return look;
    }

    function poseFor(look: LookMeshes, track: AvatarTrack, x: number, z: number, now: number, still: boolean): RigPose {
        if (still || !avatarStrideActive(track, now)) return "rest";
        const frame = gaitFrame(avatarStridePhase(track, x, z, now));
        const nearest = avatarGaitFrames.reduce((best, f) => Math.abs(f - frame) < Math.abs(best - frame) ? f : best);
        const pose = gaitPose("walk", nearest);
        return look.poses.has(pose) ? pose : "rest";
    }

    /** Place one seat. Returns the world position of its feet. */
    function place(slot: number, track: AvatarTrack, now: number, still: boolean): [number, number, number] {
        const [x, z] = avatarPosition(track, now, still);
        const y = (avatarLift(track, now, still) / LEVEL_HEIGHT) * LEVEL_RISE;
        const feet: [number, number, number] = [x + 0.5, y, z + 0.5];
        const look = lookFor(track.appearance, track.style);
        const mesh = look.poses.get(poseFor(look, track, x, z, now, still));
        let eid = actors.get(slot);
        if (mesh === undefined) return feet;
        if (eid === undefined) {
            eid = kit.spawn(mesh, kit.material("avatar", white), feet);
            actors.set(slot, eid);
        }
        if (instances.mesh.get(eid) !== mesh) instances.mesh.set(eid, mesh);
        transforms.translation.set(eid, ...feet);
        transforms.rotation.set(eid, ...eulerToQuat(0, headingYaw[avatarHeading(track, now)], 0));
        return feet;
    }

    /** Remove seats that left, and build at most one queued pose. */
    function finish(present: ReadonlySet<number>) {
        for (const [slot, eid] of actors) {
            if (present.has(slot)) continue;
            kit.world.destroy(eid);
            actors.delete(slot);
        }
        const next = pending.shift();
        if (next && !next[0].poses.has(next[1])) next[0].build?.pose(next[1]);
    }

    return { place, finish };
}
