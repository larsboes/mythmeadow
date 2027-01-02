/** The Blender exports behind the part files, and how to read them (#1). They stay in the build folder. */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { lookRequest, savedControls } from "../avatar-controls";
import { blender } from "../blender";
import { readPacked, type PackedPart } from "../../src/client/render/avatar/avatar-glb";
import type { Study } from "../../src/client/render/avatar/avatar-cast";
import { bodyRecipe, studyFor, wornLooks } from "./cast-files";

/**
 * What an export holds: a whole look with its head, hair and arms, the garments at the neutral figure, or the look's cut
 * on the body of another recipe. The last one gives that wearer's finish.
 */
type Build = { kind: "look" } | { kind: "neutral" } | { kind: "figure"; recipe: string };
/** One export and the name of its folder. */
export type Export = { key: string; study: Study; build: Build };

/** One part of an export, in the order of scripts/character/export_parts.py. */
export type PartRecord = { name: string; slug: string; piece: string; role: string; hairTrim: boolean; vertices: number; triangles: number };

export const neutralExport = (pattern: string) => `${pattern}-neutral`;
export const wornExport = (pattern: string, recipe: string) => `${pattern}-as-${recipe}`;

/** Every export behind a pattern's garments and the looks that wear them. */
export function exportsFor(pattern: string): Export[] {
    const study = studyFor(pattern), looks = [study, ...wornLooks(pattern)];
    const bodies = [...new Set(looks.map(bodyRecipe))];
    return [
        { key: neutralExport(pattern), study, build: { kind: "neutral" } },
        ...bodies.map((recipe): Export => ({ key: wornExport(pattern, recipe), study, build: { kind: "figure", recipe } })),
        ...looks.map((look): Export => ({ key: look.key, study: look, build: { kind: "look" } })),
    ];
}

/** Run one export into `<root>/<key>/`. Its parts land in `parts/`, and the Blender source beside them. */
export async function exportParts(root: string, { key, study, build }: Export) {
    const dir = join(root, key), look = join(dir, study.key), parts = join(dir, "parts");
    await mkdir(look, { recursive: true });
    for (const [file, body] of Object.entries(lookRequest(study, await savedControls(study.key)))) {
        await Bun.write(join(look, `${file}.json`), JSON.stringify(body));
    }
    if (build.kind === "look") await blender("character/generate.py", look);
    else await blender("character/generate_parts.py", look, ...(build.kind === "figure" ? [build.recipe] : []));
    await blender("character/export_parts.py", join(look, "look.blend"), join(look, "look.json"), parts);
    if (build.kind !== "look") await Bun.write(join(parts, "shaped.json"), Bun.file(join(look, "shaped.json")));
}

/** Read an export back. `shaped` maps each part that the figure field shapes to its binding in the field. */
export async function readExport(root: string, key: string) {
    const dir = join(root, key, "parts");
    const { parts: records } = await Bun.file(join(dir, "parts.json")).json() as { parts: PartRecord[] };
    const packed = new Map<string, PackedPart>(await Promise.all(records.map(async ({ slug }) =>
        [slug, readPacked(await Bun.file(join(dir, `${slug}.part`)).bytes())] as const)));
    const file = Bun.file(join(dir, "shaped.json"));
    const shaped = await file.exists() ? await file.json() as { name: string; binding: string }[] : [];
    return { dir, records, packed, shaped: new Map(shaped.map(part => [part.name, part.binding])) };
}
