/**
 * Assemble looks from their part and garment files and compare them with today's committed meshes (#32).
 *
 *   bun scripts/compare-avatar-assembly.ts <look>...
 *
 * Uses the same `assemble` and `fitGarment` as the dev-only `?parts=1` loader. For each look it prints whether each
 * committed piece rebuilds byte for byte. For each garment that differs, it prints how it was fitted and the largest
 * vertex offset and paint difference against today's part, when the two have the same vertices.
 */
import { join } from "node:path";
import { positionScale, readPacked, readPartGlb } from "../src/client/render/avatar/avatar-glb";
import { assemble, fitGarment, type PartRecord } from "../src/client/render/avatar/avatar-garments";
import { castStudy, type MeshModule } from "../src/client/render/avatar/avatar-cast";
import { decodeMeshFile } from "../src/client/render/avatar/avatar-mesh-file";

/** Compare one look. Returns the garments that differ from today. */
export async function compareLook(key: string) {
    const study = castStudy(key as Parameters<typeof castStudy>[0]);
    if (!study) throw new Error(`Unknown look ${key}`);
    const dir = join("avatar-review", "parts", key);
    const { parts: records } = await Bun.file(join(dir, "parts", "parts.json")).json() as { parts: PartRecord[] };
    const parts = new Map(await Promise.all(records.map(async r => [r.slug, readPartGlb(await Bun.file(join(dir, "glb", `${r.slug}.glb`)).bytes())] as const)));
    const pattern = "pattern" in study ? study.pattern : study.key;
    const garmentDir = join("avatar-review", "modular", pattern);
    const catalog = await Bun.file(join(garmentDir, "garments.json")).json() as { garments: { slug: string }[] };
    const owner = castStudy(pattern)!.recipe.shape;
    const garments = new Map(await Promise.all(catalog.garments.filter(g => parts.has(g.slug)).map(async ({ slug }) =>
        [slug, fitGarment(await Bun.file(join(garmentDir, "garments", `${slug}.glb`)).bytes(), study.character.toLowerCase(), study.recipe.shape, owner)] as const)));
    const module: MeshModule = await study.load();
    const { packed } = assemble(module.pieces, records, parts, garments);
    const committed = await decodeMeshFile(await Bun.file(new URL(module.meshUrl).pathname).bytes());
    const pieces = module.pieces.map((piece, i) => ({ piece, same: Buffer.from(packed[piece]!).equals(Buffer.from(committed[i]!)) }));
    let height = 0;
    for (const part of parts.values()) for (let o = 1; o < part.positions.length; o += 3) height = Math.max(height, part.positions[o]! / positionScale);
    const differing: string[] = [];
    for (const [slug, garment] of garments) {
        const today = readPacked(await Bun.file(join(dir, "parts", `${slug}.part`)).bytes());
        const sameBytes = Buffer.from(garment.positions.buffer).equals(Buffer.from(today.positions.buffer)) &&
            Buffer.from(garment.colors).equals(Buffer.from(today.colors)) && Buffer.from(garment.normals.buffer).equals(Buffer.from(today.normals.buffer));
        if (sameBytes) continue;
        if (garment.positions.length !== today.positions.length) {
            differing.push(`${slug} (${garment.fit}): ${garment.positions.length / 3} vertices, ${today.positions.length / 3} today`);
            continue;
        }
        let offset = 0, paint = 0;
        for (let i = 0; i < garment.positions.length; i += 3) {
            offset = Math.max(offset, Math.hypot(...[0, 1, 2].map(a => (garment.positions[i + a]! - today.positions[i + a]!) / positionScale)));
            for (let a = 0; a < 3; a++) paint = Math.max(paint, Math.abs(garment.colors[i + a]! - today.colors[i + a]!));
        }
        differing.push(`${slug} (${garment.fit}): offset ${(offset / height * 100).toFixed(3)} % of height, paint ${paint}/255`);
    }
    return { key, pieces, differing };
}

async function main() {
    const looks = Bun.argv.slice(2);
    if (!looks.length) throw new Error("usage: compare-avatar-assembly.ts <look>...");
    for (const look of looks) {
        const { key, pieces, differing } = await compareLook(look);
        const same = pieces.filter(p => p.same).length;
        console.log(`${key}: ${same} of ${pieces.length} pieces byte for byte${same < pieces.length ? `; differ: ${pieces.filter(p => !p.same).map(p => p.piece).join(", ")}` : ""}`);
        for (const line of differing) console.log(`  ${line}`);
    }
}

if (import.meta.main) await main();
