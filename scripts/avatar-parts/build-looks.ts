/**
 * Write the own parts, the paint, the detail image and the module of looks (#1). The garments must exist.
 *
 * Own parts are what a look does not take from its pattern's garments: head, hair, hair trims, arms and bare legs.
 * Their shape repeats across a character's outfits and only the paint changes. So each distinct shape is one file,
 * `art/characters/parts/own/<character>/<slug>.part`, with the paint of the first look that used it. A second shape of
 * the same part is `<slug>-2.part`. `looks/<look>.paint` holds what a look adds to that paint (avatar-look-paint.ts).
 *
 * `looks/<look>.ts` names a look's parts in the order of its export and links their files. A shape that is already on
 * disk is reused, so building one look leaves the others alone.
 */
import { mkdir, readdir, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { cast, type Study } from "../../src/client/render/avatar/avatar-cast";
import { partAttributes, readPartGlb, writeGlb, type PackedPart } from "../../src/client/render/avatar/avatar-glb";
import { gunzip, readGarmentFile } from "../../src/client/render/avatar/avatar-garment-file";
import { partsRoot } from "../../src/client/render/avatar/avatar-garments";
import { paintBytes, readPaint } from "../../src/client/render/avatar/avatar-look-paint";
import { detailFile, garmentSlugs, lookFiles, patternOf } from "./cast-files";
import { samePaint } from "./drift";
import { readExport, type PartRecord } from "./exports";
import { writeGarmentFile } from "./garment-encoder";
import { pieceBinding, skeleton, weigh } from "./weights";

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
export function shapeStore() {
    const store = new Map<string, Shape[]>();
    return async (study: Study, slug: string) => {
        const dir = ownDir(study), key = join(dir, slug);
        const held = store.get(key);
        if (held) return held;
        await mkdir(dir, { recursive: true });
        const number = (file: string) => file === `${slug}.part` ? 1 : Number(file.slice(slug.length).match(/^-(\d+)\.part$/)?.[1]);
        const files = (await readdir(dir)).filter(file => file.startsWith(slug) && number(file)).sort((a, b) => number(a) - number(b));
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
    const taken = new Set(shapes.map(row => row.file));
    let index = 0;
    while (taken.has(shapeFile(record.slug, index))) index++;
    const file = shapeFile(record.slug, index);
    const shape = { file, glb: shapeGlb(study, record, part), colors: part.colors };
    await Bun.write(join(ownDir(study), file), await writeGarmentFile(shape.glb));
    shapes.push(shape);
    return shape;
}

/** Whether a paint file on disk gives these parts the same paint, apart from drift. */
async function keepsPaint(path: string, painted: readonly { base: Uint8Array; colors: Uint8Array }[]) {
    const file = Bun.file(path);
    if (!await file.exists()) return false;
    try {
        const kept = readPaint(await gunzip(await file.bytes()), painted.map(part => part.base));
        return kept.every((colors, i) => samePaint(colors, painted[i]!.colors));
    } catch {
        // The look has other parts now, so its old paint does not fit them.
        return false;
    }
}

/** Delete the shapes of these characters that no look uses any more. */
export async function pruneShapes(characters: ReadonlySet<string>) {
    const used = new Set(cast.flatMap(({ key }) => lookFiles(key)));
    for (const character of characters) {
        const dir = join(partsRoot, "own", character.toLowerCase());
        for (const file of await readdir(dir)) if (!used.has(join(dir, file))) await rm(join(dir, file));
    }
}

/** Write one look from its export in `root`. */
export async function buildLook(root: string, study: Study, stored: ReturnType<typeof shapeStore>) {
    const pattern = patternOf(study), worn = await garmentSlugs(pattern);
    const { dir, records, packed } = await readExport(root, study.key);
    const painted: { base: Uint8Array; colors: Uint8Array }[] = [], rows: string[] = [];
    for (const record of records) {
        const { slug, piece, hairTrim } = record;
        const own = !worn.has(slug);
        let file = `garments/${pattern}/${slug}.garment`;
        if (own) {
            const part = packed.get(slug)!;
            const shape = await shapeFor(study, record, part, await stored(study, slug));
            painted.push({ base: shape.colors, colors: part.colors });
            file = `own/${study.character.toLowerCase()}/${shape.file}`;
        }
        rows.push(`    { slug: "${slug}", piece: "${piece}", ${own ? "own: true, " : ""}${hairTrim ? "hairTrim: true, " : ""}`
            + `url: new URL("../${file}", import.meta.url).href },`);
    }
    const paint = join(partsRoot, "looks", `${study.key}.paint`), detail = detailFile(study.key);
    if (!await keepsPaint(paint, painted)) await Bun.write(paint, Bun.gzipSync(paintBytes(painted), { level: 9 }));
    await Bun.write(detail, Bun.file(join(dir, "detail.webp")));
    await Bun.write(join(partsRoot, "looks", `${study.key}.ts`), `// Written by scripts/build-avatar.ts.
export const look = "${study.key}";
export const parts = [
${rows.join("\n")}
] as const;
export const paintUrl = new URL("./${study.key}.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/${basename(detail)}", import.meta.url).href;
`);
}
