import { eulerToQuat, MeshInstance, Transform } from "@dylanebert/shallot";
import { gaitFrame, gaitPose } from "../render/avatar/avatar-gait";
import type { RigPose } from "../render/avatar/avatar-rig";
import { avatarHeading, avatarLift, avatarPosition, avatarStrideActive, avatarStridePhase, type AvatarTrack } from "../render/scene/avatar-motion";
import { LEVEL_HEIGHT } from "../render/scene/projection";
import { avatarGaitFrames, type AvatarLooks, type LookMeshes } from "./avatar-looks";
import type { SceneKit } from "./scene-kit";
import { LEVEL_RISE } from "./terrain-mesh";

const headingYaw = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;
/** People, creatures and props carry their colors per vertex, so they share one white material. */
export const paintedLook = { color: [1, 1, 1, 1] as const, roughness: 0.7 };

/** Draw every seat with its fitted look, facing its heading and stepping through the walk frames. */
export function createAvatarActors(kit: SceneKit, looks: AvatarLooks) {
    const actors = new Map<number, number>();
    const transforms = kit.world.storage(Transform);
    const instances = kit.world.storage(MeshInstance);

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
        const look = looks.lookFor(track.appearance, track.style, true);
        const mesh = look.poses.get(poseFor(look, track, x, z, now, still));
        let eid = actors.get(slot);
        if (mesh === undefined) return feet;
        if (eid === undefined) {
            eid = kit.spawn(mesh, kit.material("painted", paintedLook), feet);
            actors.set(slot, eid);
        }
        if (instances.mesh.get(eid) !== mesh) instances.mesh.set(eid, mesh);
        transforms.translation.set(eid, ...feet);
        transforms.rotation.set(eid, ...eulerToQuat(0, headingYaw[avatarHeading(track, now)], 0));
        return feet;
    }

    /** Remove seats that left. */
    function finish(present: ReadonlySet<number>) {
        for (const [slot, eid] of actors) {
            if (present.has(slot)) continue;
            kit.world.destroy(eid);
            actors.delete(slot);
        }
    }

    return { place, finish };
}
