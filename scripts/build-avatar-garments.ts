/**
 * Write one skinned .glb per garment part of a look, with a finish for each wearer (#1 modular prototype).
 *
 *   bun scripts/build-avatar-garments.ts <look> <recipe>...
 *
 * Reads three kinds of scripts/export-avatar-parts.ts output: today's look in `avatar-review/parts/<look>/`, the neutral
 * figure in `<look>-neutral/` (`--neutral`) and every wearer in `<look>-as-<recipe>/` (`--figure <recipe>`). The last
 * two bake the paint without hair shadows (character/generate_parts.py).
 *
 * The owner's recipe is the look's own name. Its finish is the committed mesh, repainted only where the hair shadow
 * falls (`withoutHairShadow`), so a platform's paint drift stays out.
 * Writes `art/characters/parts/garments/<look>/`.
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
import { partAttributes, positionScale, readPacked, writeGlb, type PackedPart } from "../src/client/render/avatar/avatar-glb";
import { figureOf, figurePoint } from "../src/client/render/avatar/avatar-figure";
import { committedParts, garmentDir, studyFor, type PartListing } from "./avatar-parts/committed";
import { pieceBinding, skeleton, weigh } from "./avatar-parts/skeleton";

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

async function main() {
    const [look, ...recipes] = Bun.argv.slice(2);
    if (!look || !recipes.length) throw new Error("usage: build-avatar-garments.ts <look> <recipe>...");
    const study = studyFor(look);
    const { parts: today } = await Bun.file(join("avatar-review", "parts", look, "parts", "parts.json")).json() as PartListing;
    const neutral = await readParts(join("avatar-review", "parts", `${look}-neutral`));
    const wearers = await Promise.all(recipes.map(async recipe => ({
        recipe, character: recipe.split("-")[0]!,
        shape: (await Bun.file(join("art", "characters", `${recipe}.json`)).json() as { shape: Record<string, unknown> }).shape,
        packed: (await readParts(join("avatar-review", "parts", `${look}-as-${recipe}`))).packed,
    })));
    const owner = wearers.find(w => w.recipe === look);
    if (!owner) throw new Error(`List the owner's recipe ${look} among the recipes`);
    const garments = neutral.parts.filter(r => neutral.shaped.has(r.name) && r.role !== "skin" && r.role !== "hair" && !r.hairTrim);
    const committed = await committedParts(study, today);
    for (const { slug } of garments) {
        const shaded = readPacked(await Bun.file(join("avatar-review", "parts", look, "parts", `${slug}.part`)).bytes());
        owner.packed.set(slug, withoutHairShadow(committed.get(slug)!, shaded, owner.packed.get(slug)!));
    }
    const out = garmentDir(look);
    await rm(out, { recursive: true, force: true });
    const bones = skeleton(study.recipe.joints);
    const manifest = [];
    console.log(`${"garment".padEnd(32)} ${"verts".padStart(6)} ${recipes.map(r => r.split("-")[0]!.padStart(22)).join(" ")}`);
    for (const record of garments) {
        const fieldBinding = neutral.shaped.get(record.name)!;
        const own = owner.packed.get(record.slug);
        const ownFinish = own && finish(neutral.packed.get(record.slug)!, own, fieldBinding, owner.shape);
        // A part whose topology follows the figure keeps the owner's bake as its base.
        const base = own && typeof ownFinish === "string" ? "owner" : "neutral";
        const part = base === "owner" ? own! : neutral.packed.get(record.slug)!;
        const rigBinding = pieceBinding(study, record.piece);
        const weighed = weigh(part, rigBinding, study.recipe.joints);
        const attributes = partAttributes({ ...part, name: record.slug, ...weighed });
        const finishes: Record<string, string> = {};
        const cells: string[] = [];
        for (const wearer of wearers) {
            const worn = wearer.packed.get(record.slug);
            if (base === "owner") {
                const note = wearer === owner ? "owner's bake" : "field from the owner";
                finishes[wearer.character] = note;
                cells.push(note.padStart(22));
                continue;
            }
            const result = worn ? finish(part, worn, fieldBinding, wearer.shape) : "missing";
            if (typeof result === "string") {
                finishes[wearer.character] = result;
                cells.push(result.padStart(22));
                continue;
            }
            const names = finishNames(wearer.character);
            attributes[names.offset] = { data: result.offset, type: "VEC3" };
            attributes[names.normal] = { data: worn!.normals, type: "VEC3", normalized: true };
            attributes[names.color] = { data: worn!.colors, type: "VEC3", normalized: true };
            finishes[wearer.character] = "baked";
            cells.push(`residual ${(result.largest * 1000).toFixed(1)} mu`.padStart(22));
        }
        const file = writeGlb({ name: record.slug, attributes, indices: part.faces, extras: {
            look, piece: record.piece, binding: rigBinding, field: fieldBinding, role: record.role, base, owner: owner.character, finishes,
            formula: weighed.formula,
        } }, bones);
        await Bun.write(join(out, `${record.slug}.glb`), file);
        manifest.push({ slug: record.slug, name: record.name, piece: record.piece, binding: rigBinding, field: fieldBinding, base,
            formula: weighed.formula, vertices: part.projection.length, bytes: file.length, finishes });
        console.log(`${record.slug.padEnd(32)} ${String(part.projection.length).padStart(6)} ${cells.join(" ")}`);
    }
    await Bun.write(join(out, "garments.json"), JSON.stringify({ look, owner: owner.character, garments: manifest }, null, 2) + "\n");
    const bytes = manifest.reduce((sum, g) => sum + g.bytes, 0);
    console.log(`${look}: ${manifest.length} garments, ${bytes} bytes, in ${out}. Residuals in thousandths of a model unit (mu).`);
}

if (import.meta.main) await main();
