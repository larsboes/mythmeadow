/** Which looks wear which garments, and their checked-in part files and committed meshes (#1). Needs no Blender. */
import { join } from "node:path";
import { cast, castStudy, type MeshModule, type Study } from "../../src/client/render/avatar/avatar-cast";
import { wearers } from "../../src/client/render/avatar/avatar-shared";
import { cutParts, partsRoot, type PartRecord } from "../../src/client/render/avatar/avatar-garments";
import { readGarmentFile } from "../../src/client/render/avatar/avatar-garment-file";
import { decodeMeshFile } from "../../src/client/render/avatar/avatar-mesh-file";

export type PartListing = { look: string; parts: PartRecord[] };

export function studyFor(look: string): Study {
    const study = castStudy(look as Parameters<typeof castStudy>[0]);
    if (!study) throw new Error(`Unknown look ${look}`);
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

/** The export folder, under `avatar-review/parts/`, of a pattern's cut on one body. */
export const wornExport = (pattern: string, recipe: string) => `${pattern}-as-${recipe}`;

/** The scripts/export-avatar-parts.ts runs behind a pattern's garments and the listings of the looks that wear it. */
export function exportsFor(pattern: string) {
    const shared = wornLooks(pattern);
    const bodies = new Set([studyFor(pattern), ...shared].map(bodyRecipe));
    return [
        { dir: pattern, args: [pattern] },
        { dir: `${pattern}-neutral`, args: [pattern, "--neutral"] },
        ...[...bodies].map(recipe => ({ dir: wornExport(pattern, recipe), args: [pattern, "--figure", recipe] })),
        ...shared.map(({ key }) => ({ dir: key, args: [key] })),
    ];
}

/** The checked-in part listing of a look, and the folder of a pattern's garments. */
export const listingFile = (look: string) => join(partsRoot, "looks", `${look}.json`);
export const garmentDir = (pattern: string) => join(partsRoot, "garments", pattern);
export const readListing = async (look: string) => (await Bun.file(listingFile(look)).json() as PartListing).parts;

/** One checked-in garment as the glb that `fitGarment` reads. */
export const readGarment = async (pattern: string, slug: string) =>
    readGarmentFile(await Bun.file(join(garmentDir(pattern), `${slug}.garment`)).bytes());

/** The slugs of a pattern's garments. */
export const garmentSlugs = async (pattern: string) => new Set(
    (await Bun.file(join(garmentDir(pattern), "garments.json")).json() as { garments: { slug: string }[] }).garments.map(g => g.slug));

/** The packed pieces of a committed look, in the order of its module. */
export async function committedPieces(study: Study): Promise<{ module: MeshModule; packed: Uint8Array[] }> {
    const module: MeshModule = await study.load();
    return { module, packed: await decodeMeshFile(await Bun.file(new URL(module.meshUrl).pathname).bytes()) };
}

/** Every part of a look as its committed mesh stores it. */
export async function committedParts(study: Study, records: readonly PartRecord[]) {
    const { module, packed } = await committedPieces(study);
    return cutParts(module.pieces, packed, records);
}
