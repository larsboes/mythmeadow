import { wardrobeFields, type Wardrobe } from "../../../domain/characters";
import { avatarModel } from "./avatar-models";
import type { RasterContext } from "../sprite-pixels";
import { avatarFaces, avatarRasterProjection, paintFaces, type View } from "./avatar-raster";
import { avatarPoseTransform, poseAvatar, type RigPose } from "./avatar-rig";
import { gaitFrames, gaitPose } from "./avatar-gait";
import { loadSignatureMesh, signatureDyes, signatureFor, surfaceWardrobe, type SignatureName } from "./avatar-signatures";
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

type SpriteModel = { parts: Mesh[]; heelIndices?: readonly [number, number] };
const models = new Map<string, SpriteModel>();

export function spriteLook(appearance: number, style: Wardrobe) {
    return [appearance, ...wardrobeFields.map((field) => style[field])].join(":");
}

function heelIndex(vertices: readonly Vec3[], side: -1 | 1) {
    let best = 0;
    let nearest = Infinity;
    for (const [index, [x, y, z]] of vertices.entries()) {
        const distance = (x - side * .18) ** 2 + (y - .05) ** 2 + z ** 2;
        if (distance < nearest) {
            nearest = distance;
            best = index;
        }
    }
    return best;
}

function spriteContacts(model: SpriteModel, posed: Mesh[], pose: RigPose, view: View, width: number, height: number): SpriteContacts | undefined {
    if (pose === "rest" || pose === "poised" || pose === "heroic") return;
    const gait = pose.startsWith("run") ? "run" : "walk";
    // The first mesh is the body fitted to the equipped footwear.
    const base = model.parts[0]!.vertices;
    const [left, right] = model.heelIndices ??= [heelIndex(base, -1), heelIndex(base, 1)];
    const feet = posed[0]!.vertices;
    const { transform, unit } = avatarRasterProjection(view, height);
    const toRaster = (point: Vec3): SpritePoint => {
        const [x, y] = transform(point, view.center);
        return [x * unit / width, -y * unit / height];
    };
    const leftStart = avatarPoseTransform(gaitPose(gait, gaitFrames[0]))(base[left]!);
    const rightStart = avatarPoseTransform(gaitPose(gait, gaitFrames[gaitFrames.length / 2]!))(base[right]!);
    return { heels: [toRaster(feet[left]!), toRaster(feet[right]!)], starts: [toRaster(leftStart), toRaster(rightStart)] };
}

export async function bakeAvatarSprite(
    ctx: RasterContext, job: SpriteJob, loadTexture: (signature: SignatureName) => Promise<ImageData | undefined>,
) {
    const signature = signatureFor(job.appearance, job.style) ?? "rowan";
    const [, texture] = await Promise.all([loadSignatureMesh(signature), loadTexture(signature)]);
    let model = models.get(job.look);
    if (!model) {
        model = { parts: avatarModel(job.appearance, job.style) };
        if (models.size >= 6) models.delete(models.keys().next().value!);
        models.set(job.look, model);
    }
    const art = texture && {
        texture, signature, dyes: signatureDyes(signature, surfaceWardrobe(job.appearance, job.style, signature)),
    };
    ctx.clearRect(0, 0, spriteWidth, spriteHeight);
    const tilt = .33;
    const view = { yaw: headingYaw(job.direction, tilt), tilt, center: 1.43, zoom: .61 };
    const posed = poseAvatar(model.parts, job.pose);
    paintFaces(ctx, avatarFaces(posed), view, art, { outline: true, supersample: 2 });
    return spriteContacts(model, posed, job.pose, view, ctx.canvas.width, ctx.canvas.height);
}
