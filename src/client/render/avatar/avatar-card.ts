import type { Wardrobe } from "../../../domain/characters";
import { avatarModel } from "./avatar-models";
import { loadLookTexture, readAvatarTexturePixels } from "./avatar-projection";
import { avatarFaces, paintFaces, type View } from "./avatar-raster";
import { loadSignatureMesh, signatureFor } from "./avatar-signatures";

/** Used offline for the catalog and on demand for a player's saved combinations. */
export async function renderCard(ctx: CanvasRenderingContext2D, id: number, style: Wardrobe,
    view: View = { yaw: .15, tilt: .025, center: 1.65, zoom: .56 }) {
    const signature = signatureFor(id, style);
    const [, image] = await Promise.all([loadSignatureMesh(signature, style), loadLookTexture(signature, style)]);
    const texture = image && readAvatarTexturePixels(image);
    if (!texture) throw new Error(`Missing outfit texture: ${signature}`);
    const faces = avatarFaces(avatarModel(id, style));
    paintFaces(ctx, faces, view, { texture }, { supersample: 2 });
}
