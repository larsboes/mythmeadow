/**
 * Write the own parts, the paint and the module of looks (#1). Run it after scripts/build-avatar-garments.ts.
 *
 *   bun scripts/build-avatar-looks.ts [look]...
 *
 * Own parts are what a look does not take from its pattern's garments: head, hair, hair trims, arms and bare legs.
 * Their shape repeats across a character's outfits and only the paint changes. So each distinct shape is one file,
 * `art/characters/parts/own/<character>/<slug>.part`, with the paint of the first look that used it. A second shape of
 * the same part is `<slug>-2.part`. `looks/<look>.paint` holds what a look adds to that paint (avatar-look-paint.ts).
 *
 * `looks/<look>.ts` names a look's parts in the order of its export and links their files. Without a name the command
 * covers the whole cast. It reuses a shape that is already on disk, so building one look leaves the others alone.
 */
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { cast, type Study } from "../src/client/render/avatar/avatar-cast";
import { partAttributes, readPartGlb, writeGlb, type PackedPart } from "../src/client/render/avatar/avatar-glb";
import { readGarmentFile } from "../src/client/render/avatar/avatar-garment-file";
import { partsRoot } from "../src/client/render/avatar/avatar-garments";
import { paintBytes } from "../src/client/render/avatar/avatar-look-paint";
import { pieceBinding, skeleton, weigh } from "./avatar-parts/weights";
import { committedParts, garmentSlugs, patternOf, readListing, studyFor, type PartRecord } from "./avatar-parts/committed";
import { writeGarmentFile } from "./avatar-parts/garment-encoder";

/** One shape of an own part on disk: its file name, its glb and the paint in it. */
type Shape = { file: string; glb: Uint8Array; colors: Uint8Array };

const ownDir = (study: Study) => join(partsRoot, "own", study.character.toLowerCase());

/** The file name of a part's nth shape, counted from zero. */
const shapeFile = (slug: string, index: number) => `${slug}${index ? `-${index + 1}` : ""}.part`;

/** The glb of an own part. Two looks share a shape when these bytes agree for the same paint. */
function shapeGlb(study: Study, { slug, piece, role }: PartRecord, part: PackedPart) {
    const binding = pieceBinding(study, piece);
    const weighed = weigh(part, binding, study.recipe.joints);
    return writeGlb({
        name: slug, attributes: partAttributes({ ...part, name: slug, ...weighed }), indices: part.faces,
        extras: { piece, role, binding, formula: weighed.formula },
    }, skeleton(study.recipe.joints));
}

/** The shapes of each part that are on disk, in the order of their numbers. */
function shapeStore() {
    const store = new Map<string, Shape[]>();
    return async (study: Study, slug: string) => {
        const dir = ownDir(study), key = join(dir, slug);
        const held = store.get(key);
        if (held) return held;
        await mkdir(dir, { recursive: true });
        const onDisk = new Set(await readdir(dir));
        const files: string[] = [];
        while (onDisk.has(shapeFile(slug, files.length))) files.push(shapeFile(slug, files.length));
        const shapes = await Promise.all(files.map(async file => {
            const glb = await readGarmentFile(await Bun.file(join(dir, file)).bytes());
            return { file, glb, colors: readPartGlb(glb).colors };
        }));
        store.set(key, shapes);
        return shapes;
    };
}

/** Find the shape file of one own part, or write the next one. */
async function shapeFor(study: Study, record: PartRecord, part: PackedPart, shapes: Shape[]) {
    for (const shape of shapes) {
        if (shape.colors.length !== part.colors.length) continue;
        if (Buffer.from(shapeGlb(study, record, { ...part, colors: shape.colors })).equals(shape.glb)) return shape;
    }
    const file = shapeFile(record.slug, shapes.length);
    const shape = { file, glb: shapeGlb(study, record, part), colors: part.colors };
    await Bun.write(join(ownDir(study), file), await writeGarmentFile(shape.glb));
    shapes.push(shape);
    return shape;
}

async function build(study: Study, stored: ReturnType<typeof shapeStore>) {
    const records = await readListing(study.key), pattern = patternOf(study);
    const worn = await garmentSlugs(pattern), parts = await committedParts(study, records);
    const painted: { base: Uint8Array; colors: Uint8Array }[] = [], rows: string[] = [];
    for (const record of records) {
        const { slug, piece, hairTrim } = record;
        const own = !worn.has(slug);
        let file = `garments/${pattern}/${slug}.garment`;
        if (own) {
            const part = parts.get(slug)!;
            const shape = await shapeFor(study, record, part, await stored(study, slug));
            painted.push({ base: shape.colors, colors: part.colors });
            file = `own/${study.character.toLowerCase()}/${shape.file}`;
        }
        rows.push(`    { slug: "${slug}", piece: "${piece}", ${own ? "own: true, " : ""}${hairTrim ? "hairTrim: true, " : ""}`
            + `url: new URL("../${file}", import.meta.url).href },`);
    }
    await Bun.write(join(partsRoot, "looks", `${study.key}.paint`), Bun.gzipSync(paintBytes(painted), { level: 9 }));
    await Bun.write(join(partsRoot, "looks", `${study.key}.ts`), `// Written by scripts/build-avatar-looks.ts.
export const look = "${study.key}";
export const parts = [
${rows.join("\n")}
] as const;
export const paintUrl = new URL("./${study.key}.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/${study.key}-detail.webp", import.meta.url).href;
`);
}

if (import.meta.main) {
    const names = Bun.argv.slice(2);
    const stored = shapeStore();
    for (const study of names.length ? names.map(studyFor) : cast) await build(study, stored);
    console.log(`${names.length || cast.length} looks written.`);
}
