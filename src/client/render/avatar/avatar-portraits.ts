import { mapVec3s, type Vec3 } from "../mesh";
import { sharpenPixels } from "../sprite-pixels";
import { defaultWardrobe } from "../../../domain/characters";
import { castStudy, signatureWardrobe, type StudyName } from "./avatar-cast";
import { loadAvatarTexture, readAvatarTexturePixels } from "./avatar-projection";
import { avatarFaces, paintFaces } from "./avatar-raster";
import { loadSignatureMesh, signatureDyes, signatureFor, signatureParts, signatures } from "./avatar-signatures";

/** One column per character. `sharpen` restores the crisp edge of the downscaled drawings. */
type Sheet = { url: string; cell: readonly [number, number]; sharpen: boolean };

/** The illustrated chooser drawings, one cell per character appearance. */
const illustrated: Sheet = {
    url: new URL("../../../../art/characters/ui/chooser-portraits.webp", import.meta.url).href, cell: [100, 90], sharpen: true,
};
/** Fitted portraits have resting and selected rows. Both use the same head and clothing. */
export const fittedPortraitCell = [160, 144] as const;
const fitted: Sheet = {
    url: new URL("../../../../art/characters/ui/fitted-portraits.webp", import.meta.url).href, cell: fittedPortraitCell, sharpen: false,
};

const images = new Map<string, Promise<HTMLImageElement>>();

function sheetImage(url: string) {
    let image = images.get(url);
    if (!image) {
        image = new Promise((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = reject;
            element.src = url;
        });
        images.set(url, image);
        image.catch(() => images.delete(url));
    }
    return image;
}

async function paintSheetCell(ctx: CanvasRenderingContext2D, sheet: Sheet, index: number, row = 0) {
    const image = await sheetImage(sheet.url);
    const { width, height } = ctx.canvas;
    const [cellWidth, cellHeight] = sheet.cell;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, index * cellWidth, row * cellHeight, cellWidth, cellHeight, 0, 0, width, height);
    if (sheet.sharpen) {
        const image = ctx.getImageData(0, 0, width, height);
        sharpenPixels(image.data, width, height);
        ctx.putImageData(image, 0, 0);
    }
}

// Work in the reference head space of portrait.py. Lift the corners of the mouth and
// the cheeks, leaving the chin, nose and profile alone. Never deform the cached mesh.
function smile(vertex: Vec3, scale: number): Vec3 {
    const [x, y, z] = vertex;
    const cheek = Math.abs(x) / scale;
    const height = 3.15 + (y - 3.15) / scale;
    if (z < .17 * scale || cheek > .18 || height < 2.49 || height > 2.8) return vertex;
    const lift = (cx: number, cy: number, width: number, depth: number) =>
        Math.exp(-(((cheek - cx) / width) ** 2 + ((height - cy) / depth) ** 2));
    return [x, y + scale * (.015 * lift(.057, 2.602, .038, .046) + .008 * lift(.106, 2.676, .05, .052)), z];
}

/**
 * Render a fitted look's portrait from its mesh and UV detail image. This loads megabytes,
 * so the chooser reads the baked sheet and only falls back to this when the sheet is missing.
 */
export async function renderFittedPortrait(ctx: CanvasRenderingContext2D, name: StudyName, selected = false) {
    const framing = signatures[name];
    if (!framing) throw new Error(`The ${name} look is not enabled in this build.`);
    const [, image] = await Promise.all([loadSignatureMesh(name), loadAvatarTexture(name)]);
    const style = { ...defaultWardrobe };
    const study = castStudy(name)!;
    study.dress(style);
    const scale = study.recipe.shape.head_scale;
    const parts = signatureParts(name, style);
    const faces = avatarFaces(selected ? parts.map(part => ({
        ...part, vertices: mapVec3s(part.vertices, (x, y, z) => smile([x, y, z], scale)),
    })) : parts);
    const texture = image && readAvatarTexturePixels(image);
    const art = texture && { texture, signature: name, dyes: signatureDyes(name, style) };
    const view = { yaw: selected ? .03 : .18, tilt: .02, center: framing.center, zoom: framing.zoom };
    paintFaces(ctx, faces, view, art, { supersample: 2 });
}

/** Paint a character's chooser portrait in its default wardrobe: the fitted look if the build has one, else the drawing. */
export function paintAvatarPortrait(ctx: CanvasRenderingContext2D, appearance: number, selected = false) {
    const name = signatureFor(appearance, signatureWardrobe(appearance));
    const study = name && castStudy(name);
    if (study && study.key in signatures) {
        void paintSheetCell(ctx, fitted, appearance, Number(selected))
            .catch(() => renderFittedPortrait(ctx, study.key, selected))
            .catch(() => paintSheetCell(ctx, illustrated, appearance));
        return;
    }
    void paintSheetCell(ctx, illustrated, appearance).catch(() => undefined);
}
