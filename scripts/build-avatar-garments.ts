/**
 * Write a pattern's garment files, with a finish for each wearer, and the part listings of the looks that wear it (#1).
 *
 *   bun scripts/build-avatar-garments.ts <pattern>...
 *
 * Reads the exports of scripts/export-avatar-cast.ts: today's look in `avatar-review/parts/<pattern>/`, the neutral
 * figure in `<pattern>-neutral/` and each wearer in `<pattern>-as-<recipe>/`. The last two bake the paint without hair
 * shadows (character/generate_parts.py).
 *
 * The owner's finish is the committed mesh, repainted only where the hair shadow falls (`withoutHairShadow`), so a
 * platform's paint drift stays out. Writes `art/characters/parts/garments/<pattern>/` and `looks/<look>.json`.
 *
 * A garment is a part that the figure field shapes and that is neither skin nor hair. Its file holds the neutral
 * geometry with skin weights and, per wearer, a finish: the residual offset after the field, the normals and the
 * vertex paint of the look's cut on that wearer's body. Assembly applies the field, then the offset, so a finished
 * part rebuilds the wearer's bake exactly.
 *
 * Some trims change their vertex count with the figure, such as beads along a shaped edge. Such a part takes the
 * owner's bake as its base (`base: "owner"`), so the owner's look stays exact. Another wearer then gets the field's
 * difference between the two figures and the owner's paint. Any other part without a finish for a wearer falls back
 * to the field alone, with the neutral paint.
 */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { packParts, partAttributes, positionScale, readPacked, writeGlb, type PackedPart } from "../src/client/render/avatar/avatar-glb";
import { figureOf, figurePoint } from "../src/client/render/avatar/avatar-figure";
import type { Study } from "../src/client/render/avatar/avatar-cast";
import { bodyRecipe, committedParts, committedPieces, garmentDir, listingFile, studyFor, wornExport, wornLooks, type PartListing } from "./avatar-parts/committed";
import { writeGarmentFile } from "./avatar-parts/garment-encoder";
import { compareMeshes, verdict } from "./compare-avatar-mesh";
import { pieceBinding, skeleton, weigh } from "../src/client/render/avatar/avatar-weights";

/** The finish attribute names of a wearer: `_<CHARACTER>_OFFSET`, `_NORMAL` and `_COLOR`. */
export function finishNames(character: string) {
    const key = character.toUpperCase();
    return { offset: `_${key}_OFFSET`, normal: `_${key}_NORMAL`, color: `_${key}_COLOR` };
}

async function readParts(dir: string) {
    const { parts } = await Bun.file(join(dir, "parts", "parts.json")).json() as PartListing;
    const shaped = await Bun.file(join(dir, "parts", "shaped.json")).json() as { name: string; binding: string }[];
    const packed = new Map(await Promise.all(parts.map(async r =>
        [r.slug, readPacked(await Bun.file(join(dir, "parts", `${r.slug}.part`)).bytes())] as const)));
    return { parts, shaped: new Map(shaped.map(s => [s.name, s.binding])), packed };
}

const equal = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.prototype.every.call(a, (v: number, i: number) => v === b[i]);

/**
 * Today's committed part without the shadow of the hair. The two rebuilds differ only by that shadow, so a paint value
 * that they share keeps its committed byte.
 */
export function withoutHairShadow(committed: PackedPart, shaded: PackedPart, unshaded: PackedPart): PackedPart {
    for (const stream of ["positions", "normals", "dyes", "faces", "projection", "uvs"] as const) {
        if (!equal(committed[stream], shaded[stream]) || !equal(committed[stream], unshaded[stream])) {
            throw new Error(`The rebuilt ${stream} differ from the committed mesh. Export the parts again.`);
        }
    }
    return { ...committed, colors: committed.colors.map((c, i) => shaded.colors[i] === unshaded.colors[i] ? c : unshaded.colors[i]!) };
}

/** The residual offsets that take the field-fitted neutral part to the wearer's bake, or why there are none. */
function finish(neutral: PackedPart, worn: PackedPart, binding: string, shape: Record<string, unknown>) {
    if (neutral.projection.length !== worn.projection.length) return `${neutral.projection.length} → ${worn.projection.length} vertices`;
    if (!equal(neutral.faces, worn.faces)) return "triangles differ";
    if (!equal(neutral.uvs, worn.uvs)) return "UVs differ";
    if (!equal(neutral.dyes, worn.dyes)) return "dye masks differ";
    const figure = figureOf(shape);
    const offset = new Int16Array(neutral.positions.length);
    let largest = 0;
    for (let i = 0; i < neutral.projection.length; i++) {
        const p = [0, 1, 2].map(a => neutral.positions[3 * i + a]! / positionScale) as [number, number, number];
        const fitted = figurePoint(p, binding, figure);
        for (let a = 0; a < 3; a++) {
            const d = worn.positions[3 * i + a]! - Math.round(fitted[a]! * positionScale);
            offset[3 * i + a] = d;
            largest = Math.max(largest, Math.abs(d));
        }
    }
    return { offset, largest: largest / positionScale };
}

/** The checked-in listing of a look: the parts of its export, in order. Fails when the export is not today's look. */
async function writeListing(study: Study) {
    const dir = join("avatar-review", "parts", study.key, "parts");
    const { parts } = await Bun.file(join(dir, "parts.json")).json() as PartListing;
    const rebuilt = new Map(await Promise.all(parts.map(async r =>
        [r.slug, readPacked(await Bun.file(join(dir, `${r.slug}.part`)).bytes())] as const)));
    const { module, packed } = await committedPieces(study);
    const difference = compareMeshes(module.pieces.map(piece => packParts(parts.filter(r => r.piece === piece).map(r => rebuilt.get(r.slug)!))), packed);
    if (verdict(difference) === "change") throw new Error(`${study.key}: the export is not today's look. Export it again.`);
    const rows = parts.map(({ name, slug, piece, role, hairTrim, vertices, triangles }) =>
        JSON.stringify({ name, slug, piece, role, hairTrim, vertices, triangles }));
    await Bun.write(listingFile(study.key), `{"look":"${study.key}","parts":[\n${rows.join(",\n")}\n]}\n`);
}

/** Build one pattern's garments and the listings of the looks that wear them. */
async function build(pattern: string) {
    const study = studyFor(pattern);
    const { parts: today } = await Bun.file(join("avatar-review", "parts", pattern, "parts", "parts.json")).json() as PartListing;
    const neutral = await readParts(join("avatar-review", "parts", `${pattern}-neutral`));
    const wearers = await Promise.all([study, ...wornLooks(pattern)].map(async worn => ({
        character: worn.character.toLowerCase(), shape: worn.recipe.shape as Record<string, unknown>,
        packed: (await readParts(join("avatar-review", "parts", wornExport(pattern, bodyRecipe(worn))))).packed,
    })));
    const owner = wearers[0]!;
    const garments = neutral.parts.filter(r => neutral.shaped.has(r.name) && r.role !== "skin" && r.role !== "hair" && !r.hairTrim);
    const committed = await committedParts(study, today);
    for (const { slug } of garments) {
        const shaded = readPacked(await Bun.file(join("avatar-review", "parts", pattern, "parts", `${slug}.part`)).bytes());
        owner.packed.set(slug, withoutHairShadow(committed.get(slug)!, shaded, owner.packed.get(slug)!));
    }
    const out = garmentDir(pattern);
    await rm(out, { recursive: true, force: true });
    const bones = skeleton(study.recipe.joints);
    const manifest = [];
    let bytes = 0;
    for (const record of garments) {
        const fieldBinding = neutral.shaped.get(record.name)!;
        const own = owner.packed.get(record.slug)!;
        // A part whose topology follows the figure keeps the owner's bake as its base.
        const base = typeof finish(neutral.packed.get(record.slug)!, own, fieldBinding, owner.shape) === "string" ? "owner" : "neutral";
        const part = base === "owner" ? own : neutral.packed.get(record.slug)!;
        const rigBinding = pieceBinding(study, record.piece);
        const weighed = weigh(part, rigBinding, study.recipe.joints);
        const attributes = partAttributes({ ...part, name: record.slug, ...weighed });
        const finishes: Record<string, string> = {};
        for (const wearer of wearers) {
            const worn = wearer.packed.get(record.slug);
            const result = base === "owner" ? wearer === owner ? "owner's bake" : "field from the owner"
                : worn ? finish(part, worn, fieldBinding, wearer.shape) : "missing";
            finishes[wearer.character] = typeof result === "string" ? result : "baked";
            if (typeof result === "string") continue;
            const names = finishNames(wearer.character);
            attributes[names.offset] = { data: result.offset, type: "VEC3" };
            attributes[names.normal] = { data: worn!.normals, type: "VEC3", normalized: true };
            attributes[names.color] = { data: worn!.colors, type: "VEC3", normalized: true };
        }
        const file = await writeGarmentFile(writeGlb({ name: record.slug, attributes, indices: part.faces, extras: {
            look: pattern, piece: record.piece, binding: rigBinding, field: fieldBinding, role: record.role, base, owner: owner.character, finishes,
            formula: weighed.formula,
        } }, bones));
        await Bun.write(join(out, `${record.slug}.garment`), file);
        bytes += file.length;
        manifest.push({ slug: record.slug, name: record.name, piece: record.piece, binding: rigBinding, field: fieldBinding, base,
            formula: weighed.formula, vertices: part.projection.length, bytes: file.length, finishes });
    }
    await Bun.write(join(out, "garments.json"), JSON.stringify({ look: pattern, owner: owner.character, garments: manifest }, null, 2) + "\n");
    for (const look of [study, ...wornLooks(pattern)]) await writeListing(look);
    const unbaked = manifest.filter(g => Object.values(g.finishes).some(f => f !== "baked" && f !== "owner's bake")).map(g => g.slug);
    console.log(`${pattern}: ${manifest.length} garments for ${wearers.length} wearers, ${Math.round(bytes / 1024)} KB${unbaked.length ? `; without a finish for every wearer: ${unbaked.join(", ")}` : ""}`);
}

if (import.meta.main) {
    const names = Bun.argv.slice(2);
    if (!names.length) throw new Error("usage: build-avatar-garments.ts <pattern>...");
    for (const name of names) await build(name);
}
