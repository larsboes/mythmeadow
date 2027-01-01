/**
 * Assemble looks from their checked-in part and garment files and compare them with today's committed meshes (#1).
 *
 *   bun scripts/compare-avatar-assembly.ts <look>...
 *
 * Uses the same `assemble` and `fitGarment` as the dev-only `?parts=1` loader, and no Blender. For each look it prints
 * whether each committed piece rebuilds byte for byte. For each garment that differs, it prints how it was fitted and the
 * largest vertex offset and paint difference against today's part, when the two have the same vertices.
 */
import { join } from "node:path";
import { positionScale, readPartGlb } from "../src/client/render/avatar/avatar-glb";
import { assemble, fitGarment } from "../src/client/render/avatar/avatar-garments";
import { committedPieces, cutParts, garmentDir, ownDir, patternOf, studyFor, type PartListing } from "./avatar-parts/committed";

/**
 * Compare one look. Returns whether each piece is the same as today's, the garments that differ, and what the
 * comparison read: the part records, today's parts and the assembled pieces.
 */
export async function compareLook(look: string) {
    const study = studyFor(look);
    const { parts: records } = await Bun.file(join(ownDir(look), "parts.json")).json() as PartListing;
    const garmentFiles = garmentDir(patternOf(study));
    const catalog = await Bun.file(join(garmentFiles, "garments.json")).json() as { garments: { slug: string }[] };
    const worn = new Set(catalog.garments.map(g => g.slug));
    const parts = new Map(await Promise.all(records.filter(r => !worn.has(r.slug)).map(async ({ slug }) =>
        [slug, readPartGlb(await Bun.file(join(ownDir(look), `${slug}.glb`)).bytes())] as const)));
    const owner = studyFor(patternOf(study)).recipe.shape;
    const garments = new Map(await Promise.all(records.filter(r => worn.has(r.slug)).map(async ({ slug }) =>
        [slug, fitGarment(await Bun.file(join(garmentFiles, `${slug}.glb`)).bytes(), study.character.toLowerCase(), study.recipe.shape, owner)] as const)));
    const { module, packed: committed } = await committedPieces(study);
    const { packed, hairTrim } = assemble(module.pieces, records, parts, garments);
    const pieces = module.pieces.map((piece, i) => ({ piece, same: Buffer.from(packed[piece]!).equals(Buffer.from(committed[i]!)) }));
    const today = cutParts(module.pieces, committed, records);
    let height = 0;
    for (const part of today.values()) for (let o = 1; o < part.positions.length; o += 3) height = Math.max(height, part.positions[o]! / positionScale);
    const differing: string[] = [];
    for (const [slug, garment] of garments) {
        const part = today.get(slug)!;
        const same = (["positions", "normals", "colors"] as const).every(stream => Buffer.from(garment[stream].buffer).equals(Buffer.from(part[stream].buffer)));
        if (same) continue;
        if (garment.positions.length !== part.positions.length) {
            differing.push(`${slug} (${garment.fit}): ${garment.positions.length / 3} vertices, ${part.positions.length / 3} today`);
            continue;
        }
        let offset = 0, paint = 0;
        for (let i = 0; i < garment.positions.length; i += 3) {
            offset = Math.max(offset, Math.hypot(...[0, 1, 2].map(a => (garment.positions[i + a]! - part.positions[i + a]!) / positionScale)));
            for (let a = 0; a < 3; a++) paint = Math.max(paint, Math.abs(garment.colors[i + a]! - part.colors[i + a]!));
        }
        differing.push(`${slug} (${garment.fit}): offset ${(offset / height * 100).toFixed(3)} % of height, paint ${paint}/255`);
    }
    return { look, pieces, differing, hairTrim, hairTrimToday: module.hairTrim ?? [], names: module.pieces, records, worn, today, packed };
}

async function main() {
    const looks = Bun.argv.slice(2);
    if (!looks.length) throw new Error("usage: compare-avatar-assembly.ts <look>...");
    for (const name of looks) {
        const { look, pieces, differing } = await compareLook(name);
        const same = pieces.filter(p => p.same).length;
        console.log(`${look}: ${same} of ${pieces.length} pieces byte for byte${same < pieces.length ? `; differ: ${pieces.filter(p => !p.same).map(p => p.piece).join(", ")}` : ""}`);
        for (const line of differing) console.log(`  ${line}`);
    }
}

if (import.meta.main) await main();
