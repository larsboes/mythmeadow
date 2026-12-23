/**
 * Assemble a fitted look from part files (#32 prototype, dev only; see avatar-parts-switch.ts).
 *
 * The look's own parts come from `avatar-review/parts/<look>/` (scripts/export-avatar-parts.ts). When its pattern
 * has garment files in `avatar-review/modular/<pattern>/` (scripts/build-avatar-garments.ts), each garment is
 * fitted to the wearer instead. The parts join into today's pieces, so tailoring, dyes and shoes run unchanged,
 * and each decoded piece carries its joints and weights for `poseKit`, except those whose part files keep the formula rig.
 */
import { readPartGlb } from "./avatar-glb";
import { assemble, fitGarment, type PartRecord } from "./avatar-garments";
import { decodeLook } from "./avatar-mesh-codec";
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

/** The look assembled from its part files, or undefined when the look has no export under avatar-review/. */
export async function loadPartsLook(key: string, module: MeshModule): Promise<FittedMesh[] | undefined> {
    const listing = await json<{ parts: PartRecord[] }>(`/avatar-review/parts/${key}/parts/parts.json`);
    if (!listing) return undefined;
    const records = listing.parts;
    const parts = new Map(await Promise.all(records.map(async ({ slug }) =>
        [slug, readPartGlb(await bytes(`/avatar-review/parts/${key}/glb/${slug}.glb`))] as const)));
    const study = castStudy(key as Parameters<typeof castStudy>[0])!;
    const pattern = "pattern" in study ? study.pattern : study.key;
    const catalog = await json<{ garments: { slug: string }[] }>(`/avatar-review/modular/${pattern}/garments.json`);
    const owner = castStudy(pattern)!.recipe.shape;
    const garments = new Map(await Promise.all((catalog?.garments ?? []).filter(g => parts.has(g.slug)).map(async ({ slug }) =>
        [slug, fitGarment(await bytes(`/avatar-review/modular/${pattern}/garments/${slug}.glb`),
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
