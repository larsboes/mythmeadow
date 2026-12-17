import { lookFields, type Wardrobe } from "../../../domain/characters";
import { castStudy } from "./avatar-cast";
import { avatarModel } from "./avatar-models";
import type { RasterContext } from "../sprite-pixels";
import { avatarFaces, avatarRasterProjection, paintFaces, type View } from "./avatar-raster";
import { avatarPoseTransform, poseAvatar, type RigPose, type RigMesh, type RigJoints } from "./avatar-rig";
import { gaitFrames, gaitPose } from "./avatar-gait";
import { faceTexture } from "./avatar-face";
import { faceSource, loadSignatureMesh, rigJoints, signatureDyes, signatureFor, spriteFrame, type SignatureName } from "./avatar-signatures";
import { vec3At, type Mesh, type Vec3 } from "../mesh";
import { headingYaw, type Heading } from "../scene/heading";

export const spriteWidth = 176;
export const spriteHeight = 188;
export type SpriteJob = { key: string; look: string; appearance: number; style: Wardrobe; direction: Heading; pose: RigPose; scale?: 1 | 2 };
type SpritePoint = readonly [number, number];

/** Left and right heels in raster-relative coordinates, at this pose and at their first contact. */
export type SpriteContacts = {
    heels: readonly [SpritePoint, SpritePoint];
    starts: readonly [SpritePoint, SpritePoint];
};
export type SpriteReply = { key: string; bitmap?: ImageBitmap; contacts?: SpriteContacts };

type Heel = readonly [part: number, vertex: number];
type SpriteModel = { parts: RigMesh[]; joints: RigJoints; heels?: readonly [Heel, Heel]; faceAtlas?: ImageData };
const models = new Map<string, SpriteModel>();

export function spriteLook(appearance: number, style: Wardrobe) {
    return [appearance, ...lookFields.map((field) => style[field])].join(":");
}

/** The drawn vertex nearest the rig's reference heel. A vertex no face uses would track an invisible foot. */
function findHeel(parts: readonly Mesh[], side: -1 | 1): Heel {
    let best: Heel = [0, 0];
    let nearest = Infinity;
    for (const [part, { vertices, faces }] of parts.entries()) {
        for (const index of faces) {
            const [x, y, z] = vec3At(vertices, index);
            const distance = (x - side * .18) ** 2 + (y - .05) ** 2 + z ** 2;
            if (distance < nearest) {
                nearest = distance;
                best = [part, index];
            }
        }
    }
    return best;
}

function spriteContacts(model: SpriteModel, posed: Mesh[], pose: RigPose, view: View, width: number, height: number): SpriteContacts | undefined {
    if (pose === "rest" || pose === "poised" || pose === "heroic") return;
    const gait = pose.startsWith("run") ? "run" : "walk";
    const [left, right] = model.heels ??= [findHeel(model.parts, -1), findHeel(model.parts, 1)];
    const start = ([part, index]: Heel, frame: typeof gaitFrames[number]) => {
        const mesh = model.parts[part]!;
        return avatarPoseTransform(gaitPose(gait, frame), model.joints)(vec3At(mesh.vertices, index), undefined, mesh.binding);
    };
    const now = ([part, index]: Heel) => vec3At(posed[part]!.vertices, index);
    const { transform, unit } = avatarRasterProjection(view, height);
    const toRaster = (point: Vec3): SpritePoint => {
        const [x, y] = transform(point, view.center);
        return [x * unit / width, -y * unit / height];
    };
    const leftStart = start(left, gaitFrames[0]);
    const rightStart = start(right, gaitFrames[gaitFrames.length / 2]!);
    return { heels: [toRaster(now(left)), toRaster(now(right))], starts: [toRaster(leftStart), toRaster(rightStart)] };
}

/** Use one raster transform for the mesh, contacts and visual bounds checks. */
export function spriteView(signature: SignatureName, direction: Heading): View {
    const tilt = .33;
    const { center, zoom } = spriteFrame(signature);
    return { yaw: headingYaw(direction, tilt), tilt, center, zoom };
}

export async function bakeAvatarSprite(
    ctx: RasterContext, job: SpriteJob, loadTexture: (signature: SignatureName) => Promise<ImageData | undefined>,
) {
    const signature = signatureFor(job.appearance, job.style) ?? "rowan";
    const donor = faceSource(signature, job.style);
    const [, outfit, portrait] = await Promise.all([loadSignatureMesh(signature, job.style),
        loadTexture(signature), donor && loadTexture(donor)]);
    let model = models.get(job.look);
    if (!model) {
        model = { parts: avatarModel(job.appearance, job.style), joints: rigJoints(signature, job.style) };
        if (models.size >= 6) models.delete(models.keys().next().value!);
        models.set(job.look, model);
    }
    const texture = outfit && portrait ? model.faceAtlas ??= faceTexture(outfit, portrait) : outfit;
    const art = texture && {
        texture, signature, dyes: signatureDyes(signature, job.style),
    };
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const view = spriteView(signature, job.direction);
    const posed = poseAvatar(model.parts, job.pose, model.joints);
    paintFaces(ctx, avatarFaces(posed), view, art, { outline: true, supersample: 2, sharpen: !!castStudy(signature) });
    return spriteContacts(model, posed, job.pose, view, ctx.canvas.width, ctx.canvas.height);
}
