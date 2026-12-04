import { wardrobeFields, type Wardrobe } from "../../../domain/characters";
import { avatarModel } from "./avatar-models";
import type { RasterContext } from "../sprite-pixels";
import { avatarFaces, avatarRasterProjection, paintFaces, type View } from "./avatar-raster";
import { avatarPoseTransform, poseAvatar, type RigPose } from "./avatar-rig";
import { gaitFrames, gaitPose } from "./avatar-gait";
import { loadSignatureMesh, rigJoints, signatureDyes, signatureFor, surfaceWardrobe, type SignatureName } from "./avatar-signatures";
import type { RigJoints } from "./avatar-rig";
import type { Mesh, Vec3 } from "../mesh";
import { headingYaw, type Heading } from "../scene/heading";

export const spriteWidth = 176;
export const spriteHeight = 188;
export type SpriteJob = { key: string; look: string; appearance: number; style: Wardrobe; direction: Heading; pose: RigPose };
type SpritePoint = readonly [number, number];

/** Left and right heels in raster-relative coordinates, at this pose and at their first contact. */
export type SpriteContacts = {
    heels: readonly [SpritePoint, SpritePoint];
    starts: readonly [SpritePoint, SpritePoint];
};
export type SpriteReply = { key: string; bitmap?: ImageBitmap; contacts?: SpriteContacts };

type Heel = readonly [part: number, vertex: number];
type SpriteModel = { parts: Mesh[]; joints: RigJoints; heels?: readonly [Heel, Heel] };
const models = new Map<string, SpriteModel>();

export function spriteLook(appearance: number, style: Wardrobe) {
    return [appearance, ...wardrobeFields.map((field) => style[field])].join(":");
}

/** The drawn vertex nearest the rig's reference heel. A vertex no face uses would track an invisible foot. */
function findHeel(parts: readonly Mesh[], side: -1 | 1): Heel {
    let best: Heel = [0, 0];
    let nearest = Infinity;
    for (const [part, { vertices, faces }] of parts.entries()) {
        for (const face of faces) {
            for (const index of face) {
                const [x, y, z] = vertices[index]!;
                const distance = (x - side * .18) ** 2 + (y - .05) ** 2 + z ** 2;
                if (distance < nearest) {
                    nearest = distance;
                    best = [part, index];
                }
            }
        }
    }
    return best;
}

function spriteContacts(model: SpriteModel, posed: Mesh[], pose: RigPose, view: View, width: number, height: number): SpriteContacts | undefined {
    if (pose === "rest" || pose === "poised" || pose === "heroic") return;
    const gait = pose.startsWith("run") ? "run" : "walk";
    const [left, right] = model.heels ??= [findHeel(model.parts, -1), findHeel(model.parts, 1)];
    const rest = ([part, index]: Heel) => model.parts[part]!.vertices[index]!;
    const now = ([part, index]: Heel) => posed[part]!.vertices[index]!;
    const { transform, unit } = avatarRasterProjection(view, height);
    const toRaster = (point: Vec3): SpritePoint => {
        const [x, y] = transform(point, view.center);
        return [x * unit / width, -y * unit / height];
    };
    const leftStart = avatarPoseTransform(gaitPose(gait, gaitFrames[0]), model.joints)(rest(left));
    const rightStart = avatarPoseTransform(gaitPose(gait, gaitFrames[gaitFrames.length / 2]!), model.joints)(rest(right));
    return { heels: [toRaster(now(left)), toRaster(now(right))], starts: [toRaster(leftStart), toRaster(rightStart)] };
}

export async function bakeAvatarSprite(
    ctx: RasterContext, job: SpriteJob, loadTexture: (signature: SignatureName) => Promise<ImageData | undefined>,
) {
    const signature = signatureFor(job.appearance, job.style) ?? "rowan";
    const [, texture] = await Promise.all([loadSignatureMesh(signature), loadTexture(signature)]);
    let model = models.get(job.look);
    if (!model) {
        model = { parts: avatarModel(job.appearance, job.style), joints: rigJoints(signature) };
        if (models.size >= 6) models.delete(models.keys().next().value!);
        models.set(job.look, model);
    }
    const art = texture && {
        texture, signature, dyes: signatureDyes(signature, surfaceWardrobe(job.appearance, job.style, signature)),
    };
    ctx.clearRect(0, 0, spriteWidth, spriteHeight);
    const tilt = .33;
    const view = { yaw: headingYaw(job.direction, tilt), tilt, center: 1.43, zoom: .61 };
    const posed = poseAvatar(model.parts, job.pose, model.joints);
    paintFaces(ctx, avatarFaces(posed), view, art, { outline: true, supersample: 2 });
    return spriteContacts(model, posed, job.pose, view, ctx.canvas.width, ctx.canvas.height);
}
