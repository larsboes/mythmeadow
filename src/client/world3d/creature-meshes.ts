import type { MeshHandle } from "@dylanebert/shallot";
import { creatures } from "../render/creature-models";
import { avatarShape } from "./avatar-meshes";
import type { SceneKit } from "./scene-kit";

/** The shared mesh of one creature model, in model units and facing +z. Undefined for an unknown model. */
export function creatureMesh(kit: SceneKit, model: string): MeshHandle | undefined {
    const parts = creatures[model];
    return parts && kit.shape(`creature:${model}`, () => avatarShape(parts, 1));
}
