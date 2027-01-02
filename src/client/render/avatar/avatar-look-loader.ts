/**
 * Load a fitted look from its part files (#1).
 *
 * The look's module in `art/characters/parts/looks/` names its parts in order (scripts/avatar-parts/build-looks.ts). Garments
 * are fitted to the wearer. Own parts take the look's paint. The parts join into one mesh per rig binding or panel, and
 * each piece carries its joints and weights for `poseKit`, except a piece that keeps the formula rig.
 */
import { assemble, fitGarment, type Fit, type Skinned } from "./avatar-garments";
import { gunzip, readGarmentFile } from "./avatar-garment-file";
import { readPartGlb } from "./avatar-glb";
import { readPaint } from "./avatar-look-paint";
import { decodeLook } from "./avatar-mesh-codec";
import { fetchBytes } from "./avatar-mesh-file";
import { castStudy, type LookModule } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";

/** Fetch a look's part files, fit them to the wearer and join them into packed pieces. */
export async function assembleLook({ look, parts: rows, paintUrl }: LookModule) {
    const study = castStudy(look);
    if (!study) throw new Error(`Unknown look ${look}`);
    const pattern = "pattern" in study ? study.pattern : study.key;
    const owner = castStudy(pattern)!.recipe.shape, { shape } = study.recipe;
    const [paint, ...files] = await Promise.all([fetchBytes(paintUrl).then(gunzip),
        ...rows.map(({ url }) => fetchBytes(url).then(readGarmentFile))]);
    const parts = new Map<string, Skinned & { fit?: Fit }>(rows.map(({ slug, own }, i) =>
        [slug, own ? readPartGlb(files[i]!) : fitGarment(files[i]!, study.character.toLowerCase(), shape, owner)]));
    const own = rows.filter(row => row.own).map(({ slug }) => parts.get(slug)!);
    readPaint(paint!, own.map(part => part.colors)).forEach((colors, i) => { own[i]!.colors = colors; });
    return { ...assemble(rows, parts), parts };
}

/** The packed pieces of a look, by piece name. */
export const readLook = async (module: LookModule) => (await assembleLook(module)).packed;

/** Load a fitted look. The body carries `hairTrim`. */
export async function loadLook(module: LookModule): Promise<FittedMesh[]> {
    const { packed, skins, formula, hairTrim } = await assembleLook(module);
    const kit = decodeLook(packed);
    if (hairTrim.length) kit[0]!.hairTrim = hairTrim;
    return kit.map(part => {
        const piece = part.panel ?? part.binding!;
        return formula.has(piece) ? part : { ...part, ...skins[piece]! };
    });
}
