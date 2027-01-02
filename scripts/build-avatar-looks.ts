/**
 * Write the parts that a look does not take from its pattern's garments: head, hair, arms and bare legs (#1).
 *
 *   bun scripts/build-avatar-looks.ts <look>...
 *
 * Cuts them from the committed mesh, so they match today's look exactly and need no Blender. Writes
 * `art/characters/parts/looks/<look>/`. The part listing comes from `avatar-review/parts/<look>/`
 * (scripts/export-avatar-parts.ts) when that export exists, otherwise from the checked-in `parts.json`.
 * Build the pattern's garments first (scripts/build-avatar-garments.ts).
 */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { partAttributes, writeGlb } from "../src/client/render/avatar/avatar-glb";
import { committedParts, garmentDir, ownDir, patternOf, studyFor, type PartListing } from "./avatar-parts/committed";
import { pieceBinding, skeleton, weigh } from "./avatar-parts/skeleton";

async function build(look: string) {
    const study = studyFor(look);
    const out = ownDir(look);
    const exported = Bun.file(join("avatar-review", "parts", look, "parts", "parts.json"));
    const listed = await exported.exists() ? exported : Bun.file(join(out, "parts.json"));
    const { parts: records } = await listed.json() as PartListing;
    const catalog = await Bun.file(join(garmentDir(patternOf(study)), "garments.json")).json() as { garments: { slug: string }[] };
    const worn = new Set(catalog.garments.map(g => g.slug));
    const parts = await committedParts(study, records);
    const bones = skeleton(study.recipe.joints);
    await rm(out, { recursive: true, force: true });
    const own = records.filter(r => !worn.has(r.slug));
    let bytes = 0;
    for (const { slug, piece, role, hairTrim } of own) {
        const part = parts.get(slug)!;
        const binding = pieceBinding(study, piece);
        const { formula, ...weights } = weigh(part, binding, study.recipe.joints);
        const file = writeGlb({ name: slug, attributes: partAttributes({ ...part, name: slug, ...weights }), indices: part.faces,
            extras: { look, piece, binding, role, hairTrim, formula } }, bones);
        await Bun.write(join(out, `${slug}.glb`), file);
        bytes += file.length;
    }
    const listing = records.map(({ name, slug, piece, role, hairTrim, vertices, triangles }) =>
        ({ name, slug, piece, role, hairTrim, vertices, triangles }));
    await Bun.write(join(out, "parts.json"), JSON.stringify({ look, parts: listing }, null, 2) + "\n");
    console.log(`${look}: ${own.length} own parts, ${bytes} bytes, in ${out}`);
}

if (import.meta.main) {
    const looks = Bun.argv.slice(2);
    if (!looks.length) throw new Error("usage: build-avatar-looks.ts <look>...");
    for (const look of looks) await build(look);
}
