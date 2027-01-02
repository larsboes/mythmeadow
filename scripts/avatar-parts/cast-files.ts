/** Which looks wear which garments, and their checked-in files (#1). Needs no Blender. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cast, castStudy, type Study } from "../../src/client/render/avatar/avatar-cast";
import { wearers } from "../../src/client/render/avatar/avatar-shared";
import { partsRoot } from "../../src/client/render/avatar/avatar-garments";
import { readGarmentFile } from "../../src/client/render/avatar/avatar-garment-file";

export function studyFor(look: string): Study {
    const study = castStudy(look as Parameters<typeof castStudy>[0]);
    if (!study) throw new Error(`Unknown fitted look: ${look}. Use --help for the list.`);
    return study;
}

/** The look whose garments this look wears. */
export const patternOf = (study: Study) => "pattern" in study ? study.pattern : study.key;

/** Every look whose garments are its own, in cast order. */
export const patterns = (): string[] => cast.filter(study => !("pattern" in study)).map(study => study.key);

/** The looks of other characters that wear this pattern, in cast order. */
export const wornLooks = (pattern: string) => cast.filter(study => "pattern" in study && study.pattern === pattern);

/** Looks that generate.py builds from another recipe file. Keep equal to `RECIPES` in scripts/character/generate_parts.py. */
const recipes: Readonly<Record<string, string>> = { "mira-promenade": "mira-study", "kit-evening": "kit-survey" };

/** The recipe file with the body of this look's wearer. A shared look takes the body of `wearers` in avatar-shared.ts. */
export const bodyRecipe = (study: Study) =>
    "pattern" in study ? wearers[study.character as keyof typeof wearers] : recipes[study.key] ?? study.key;

/** The folder of a pattern's garments. */
export const garmentDir = (pattern: string) => join(partsRoot, "garments", pattern);

/** One checked-in garment as the glb that `fitGarment` reads. */
export const readGarment = async (pattern: string, slug: string) =>
    readGarmentFile(await Bun.file(join(garmentDir(pattern), `${slug}.garment`)).bytes());

/** The slugs of a pattern's garments. */
export const garmentSlugs = async (pattern: string) => new Set(
    (await Bun.file(join(garmentDir(pattern), "garments.json")).json() as { garments: { slug: string }[] }).garments.map(g => g.slug));

/** The UV detail image of a look. */
export const detailFile = (look: string) => `art/characters/meshes/${look}-detail.webp`;

/** Every runtime file of a look, as repository paths. Its garments and own parts also serve other looks. */
export function lookFiles(look: string) {
    const module = `${partsRoot}/looks/${look}.ts`;
    const parts = [...readFileSync(module, "utf8").matchAll(/"\.\.\/((?:own|garments)\/[^"]+)"/g)].map(([, file]) => `${partsRoot}/${file}`);
    return [module, `${partsRoot}/looks/${look}.paint`, detailFile(look), ...parts];
}
