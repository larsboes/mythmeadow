import { wardrobeFields, type Wardrobe } from "../../../domain/characters";
import { avatarModel } from "./avatar-models";
import type { RasterContext } from "./avatar-projection";
import { avatarFaces, paintFaces } from "./avatar-raster";
import { poseAvatar, type RigPose } from "./avatar-rig";
import { loadSignatureMesh, signatureDyes, signatureFor, surfaceWardrobe, type SignatureName } from "./avatar-signatures";
import type { Mesh } from "../mesh";
import { headingYaw, type Heading } from "../scene/heading";

export const spriteWidth = 176;
export const spriteHeight = 188;
export type SpriteJob = { key: string; look: string; appearance: number; style: Wardrobe; direction: Heading; pose: RigPose };
export type SpriteReply = { key: string; bitmap?: ImageBitmap };

const models = new Map<string, Mesh[]>();

export function spriteLook(appearance: number, style: Wardrobe) {
    return [appearance, ...wardrobeFields.map((field) => style[field])].join(":");
}

export async function bakeAvatarSprite(
    ctx: RasterContext, job: SpriteJob, loadTexture: (signature: SignatureName) => Promise<ImageData | undefined>,
) {
    const signature = signatureFor(job.appearance, job.style) ?? "rowan";
    const [, texture] = await Promise.all([loadSignatureMesh(signature), loadTexture(signature)]);
    let model = models.get(job.look);
    if (!model) {
        model = avatarModel(job.appearance, job.style);
        if (models.size >= 6) models.delete(models.keys().next().value!);
        models.set(job.look, model);
    }
    const art = texture && {
        texture, signature, dyes: signatureDyes(signature, surfaceWardrobe(job.appearance, job.style, signature)),
    };
    ctx.clearRect(0, 0, spriteWidth, spriteHeight);
    const tilt = .33;
    paintFaces(ctx, avatarFaces(poseAvatar(model, job.pose)), {
        yaw: headingYaw(job.direction, tilt), tilt, center: 1.43, zoom: .61,
    }, art, { outline: true, supersample: 2 });
}
