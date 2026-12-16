import { sharpenPixels } from "../sprite-pixels";
import { defaultWardrobe } from "../../../domain/characters";
import { castStudy, signatureWardrobe, type StudyName } from "./avatar-cast";
import { loadAvatarTexture, readAvatarTexturePixels } from "./avatar-projection";
import { avatarFaces, paintFaces } from "./avatar-raster";
import { loadSignatureMesh, signatureDyes, signatureFor, signatureParts, signatures } from "./avatar-signatures";

/** One row of portraits, one cell per index. `sharpen` restores the crisp edge of the downscaled drawings. */
type Sheet = { url: string; cell: readonly [number, number]; sharpen: boolean };

/** The illustrated chooser drawings, one cell per character appearance. */
const illustrated: Sheet = {
    url: new URL("../../../../art/characters/ui/chooser-portraits.webp", import.meta.url).href, cell: [100, 90], sharpen: true,
};
/** Fitted Blender looks, one cell per character, rendered by `bun run bake:portraits` at the chooser size. */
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

async function paintSheetCell(ctx: CanvasRenderingContext2D, sheet: Sheet, index: number) {
    const image = await sheetImage(sheet.url);
    const { width, height } = ctx.canvas;
    const [cellWidth, cellHeight] = sheet.cell;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, index * cellWidth, 0, cellWidth, cellHeight, 0, 0, width, height);
    if (sheet.sharpen) {
        const image = ctx.getImageData(0, 0, width, height);
        sharpenPixels(image.data, width, height);
        ctx.putImageData(image, 0, 0);
    }
}

/**
 * Render a fitted look's portrait from its mesh and UV detail image. This loads megabytes,
 * so the chooser reads the baked sheet and only falls back to this when the sheet is missing.
 */
export async function renderFittedPortrait(ctx: CanvasRenderingContext2D, name: StudyName) {
    const framing = signatures[name];
    if (!framing) throw new Error(`The ${name} look is not enabled in this build.`);
    const [, image] = await Promise.all([loadSignatureMesh(name), loadAvatarTexture(name)]);
    const style = { ...defaultWardrobe };
    castStudy(name)!.dress(style);
    const faces = avatarFaces(signatureParts(name, style));
    const texture = image && readAvatarTexturePixels(image);
    const art = texture && { texture, signature: name, dyes: signatureDyes(name, style) };
    const view = { yaw: .18, tilt: .02, center: framing.center, zoom: framing.zoom };
    paintFaces(ctx, faces, view, art, { supersample: 2 });
}

/** Paint a character's chooser portrait in its default wardrobe: the fitted look if the build has one, else the drawing. */
export function paintAvatarPortrait(ctx: CanvasRenderingContext2D, appearance: number) {
    const name = signatureFor(appearance, signatureWardrobe(appearance));
    const study = name && castStudy(name);
    if (study && study.key in signatures) {
        void paintSheetCell(ctx, fitted, appearance)
            .catch(() => renderFittedPortrait(ctx, study.key))
            .catch(() => paintSheetCell(ctx, illustrated, appearance));
        return;
    }
    void paintSheetCell(ctx, illustrated, appearance).catch(() => undefined);
}
