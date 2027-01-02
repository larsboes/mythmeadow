/**
 * Assemble a fitted look from part files (#1 prototype, dev only; see avatar-parts-switch.ts).
 *
 * The look's own parts are cut from today's mesh by its listing in `art/characters/parts/looks/<look>.json`. Its garments
 * come from `art/characters/parts/garments/<pattern>/` (scripts/build-avatar-garments.ts), fitted to the wearer.
 * The parts join into today's pieces, so tailoring, dyes and shoes run unchanged. Each decoded piece carries its
 * joints and weights for `poseKit`, except those whose part files keep the formula rig.
 */
import { assemble, cutParts, fitGarment, ownParts, partsRoot, type PartRecord } from "./avatar-garments";
import { readGarmentFile } from "./avatar-garment-file";
import { decodeLook, readLook } from "./avatar-mesh-codec";
import { castStudy, type MeshModule } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";

/** Fetch JSON, or undefined when the dev server has no such file (it answers with its index page). */
async function json<T>(url: string): Promise<T | undefined> {
    const response = await fetch(url);
    if (!response.ok || !response.headers.get("content-type")?.includes("json")) return undefined;
    return await response.json() as T;
}

async function bytes(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
}

/** The look assembled from its part files, or undefined when the look has none. */
export async function loadPartsLook(key: string, module: MeshModule): Promise<FittedMesh[] | undefined> {
    const listing = await json<{ parts: PartRecord[] }>(`/${partsRoot}/looks/${key}.json`);
    if (!listing) return undefined;
    const records = listing.parts;
    const study = castStudy(key as Parameters<typeof castStudy>[0])!;
    const pattern = "pattern" in study ? study.pattern : study.key;
    const catalog = await json<{ garments: { slug: string }[] }>(`/${partsRoot}/garments/${pattern}/garments.json`);
    const worn = new Set(catalog?.garments.map(g => g.slug));
    const today = await readLook(module);
    const parts = ownParts(study, cutParts(module.pieces, module.pieces.map(piece => today[piece]!), records), records, worn);
    const owner = castStudy(pattern)!.recipe.shape;
    const garments = new Map(await Promise.all(records.filter(r => worn.has(r.slug)).map(async ({ slug }) =>
        [slug, fitGarment(await readGarmentFile(await bytes(`/${partsRoot}/garments/${pattern}/${slug}.garment`)),
            study.character.toLowerCase(), study.recipe.shape, owner)] as const)));
    const { packed, skins, formula, hairTrim, fits } = assemble(module.pieces, records, parts, garments);
    const kit = decodeLook(packed);
    if (hairTrim.length) kit[0]!.hairTrim = hairTrim;
    if (garments.size) console.info(`${key}: garments fitted from ${pattern}: ${JSON.stringify(fits)}`);
    return kit.map(part => {
        const piece = part.panel ?? part.binding!;
        return formula.has(piece) ? part : { ...part, ...skins[piece]! };
    });
}
