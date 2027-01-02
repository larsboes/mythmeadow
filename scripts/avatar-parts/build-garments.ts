/**
 * Write a pattern's garment files, with a finish for each wearer (#1).
 *
 * Reads the neutral figure and each wearer's cut from a build folder (exports.ts). Both bake the paint without hair
 * shadows (character/generate_parts.py).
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
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { partAttributes, positionScale, writeGlb, type PackedPart } from "../../src/client/render/avatar/avatar-glb";
import { readGarmentFile } from "../../src/client/render/avatar/avatar-garment-file";
import { figureOf, figurePoint } from "../../src/client/render/avatar/avatar-figure";
import { bodyRecipe, garmentDir, studyFor, wornLooks } from "./cast-files";
import { onlyDrifts } from "./drift";
import { neutralExport, readExport, wornExport } from "./exports";
import { writeGarmentFile } from "./garment-encoder";
import { pieceBinding, skeleton, weigh } from "./weights";

const equal = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.prototype.every.call(a, (v: number, i: number) => v === b[i]);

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

/** Build one pattern's garments from the exports in `root`. */
export async function buildGarments(root: string, pattern: string) {
    const study = studyFor(pattern);
    const neutral = await readExport(root, neutralExport(pattern));
    const wearers = await Promise.all([study, ...wornLooks(pattern)].map(async worn => ({
        character: worn.character.toLowerCase(), shape: worn.recipe.shape as Record<string, unknown>,
        packed: (await readExport(root, wornExport(pattern, bodyRecipe(worn)))).packed,
    })));
    const owner = wearers[0]!;
    const garments = neutral.records.filter(r => neutral.shaped.has(r.name) && r.role !== "skin" && r.role !== "hair" && !r.hairTrim);
    const out = garmentDir(pattern);
    await mkdir(out, { recursive: true });
    const files = new Set([...garments.map(({ slug }) => `${slug}.garment`), "garments.json"]);
    for (const file of await readdir(out)) if (!files.has(file)) await rm(join(out, file));
    const bones = skeleton(study.recipe.joints);
    const manifest = [];
    let bytes = 0, drifted = 0;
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
            const key = wearer.character.toUpperCase();
            attributes[`_${key}_OFFSET`] = { data: result.offset, type: "VEC3" };
            attributes[`_${key}_NORMAL`] = { data: worn!.normals, type: "VEC3", normalized: true };
            attributes[`_${key}_COLOR`] = { data: worn!.colors, type: "VEC3", normalized: true };
        }
        const glb = writeGlb({ name: record.slug, attributes, indices: part.faces, extras: {
            look: pattern, piece: record.piece, binding: rigBinding, field: fieldBinding, role: record.role, base, owner: owner.character, finishes,
            formula: weighed.formula,
        } }, bones);
        const target = Bun.file(join(out, `${record.slug}.garment`));
        const kept = await target.exists() ? await target.bytes() : undefined;
        const drifts = kept !== undefined && onlyDrifts(glb, await readGarmentFile(kept));
        const file = drifts ? kept : await writeGarmentFile(glb);
        if (drifts) drifted++;
        else await Bun.write(target, file);
        bytes += file.length;
        manifest.push({ slug: record.slug, name: record.name, piece: record.piece, binding: rigBinding, field: fieldBinding, base,
            formula: weighed.formula, vertices: part.projection.length, bytes: file.length, finishes });
    }
    await Bun.write(join(out, "garments.json"), JSON.stringify({ look: pattern, owner: owner.character, garments: manifest }, null, 2) + "\n");
    const unbaked = manifest.filter(g => Object.values(g.finishes).some(f => f !== "baked" && f !== "owner's bake")).map(g => g.slug);
    console.info(`${pattern}: ${manifest.length} garments for ${wearers.length} wearers, ${Math.round(bytes / 1024)} KB, ${drifted} kept unchanged`
        + `${unbaked.length ? `; without a finish for every wearer: ${unbaked.join(", ")}` : ""}`);
}
