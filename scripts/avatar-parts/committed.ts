/** Read a look's committed mesh back into the named parts of its part listing, without Blender (#1 prototype). */
import { join } from "node:path";
import { castStudy, type MeshModule, type Study } from "../../src/client/render/avatar/avatar-cast";
import { partsRoot, type PartRecord } from "../../src/client/render/avatar/avatar-garments";
import { readPacked, type PackedPart } from "../../src/client/render/avatar/avatar-glb";
import { decodeMeshFile } from "../../src/client/render/avatar/avatar-mesh-file";

/** One row of `parts.json`, which scripts/character/export_parts.py writes in export order. */
export type ListedPart = PartRecord & { name: string; role: string; vertices: number };
export type PartListing = { look: string; parts: ListedPart[] };

export function studyFor(look: string): Study {
    const study = castStudy(look as Parameters<typeof castStudy>[0]);
    if (!study) throw new Error(`Unknown look ${look}`);
    return study;
}

/** The look whose garments this look wears. */
export const patternOf = (study: Study) => "pattern" in study ? study.pattern : study.key;

/** The checked-in folder of a look's own parts, or of a pattern's garments. */
export const ownDir = (look: string) => join(partsRoot, "looks", look);
export const garmentDir = (pattern: string) => join(partsRoot, "garments", pattern);

/** The packed pieces of a committed look, in the order of its module. */
export async function committedPieces(study: Study): Promise<{ module: MeshModule; packed: Uint8Array[] }> {
    const module: MeshModule = await study.load();
    return { module, packed: await decodeMeshFile(await Bun.file(new URL(module.meshUrl).pathname).bytes()) };
}

/** Cut joined pieces into the listed parts. A piece holds its parts in listing order. */
export function cutParts(names: readonly string[], packed: readonly Uint8Array[], records: readonly ListedPart[]) {
    const parts = new Map<string, PackedPart>();
    names.forEach((piece, i) => {
        const whole = readPacked(packed[i]!);
        let v = 0, f = 0;
        for (const { slug, vertices, triangles } of records.filter(r => r.piece === piece)) {
            const first = v, end = v + vertices, last = f + 3 * triangles;
            parts.set(slug, {
                positions: whole.positions.slice(3 * v, 3 * end), normals: whole.normals.slice(3 * v, 3 * end),
                colors: whole.colors.slice(3 * v, 3 * end), dyes: whole.dyes.slice(3 * v, 3 * end),
                faces: whole.faces.slice(f, last).map(index => index - first),
                projection: whole.projection.slice(v, end), uvs: whole.uvs.slice(2 * v, 2 * end),
            });
            v = end;
            f = last;
        }
        if (v !== whole.projection.length || f !== whole.faces.length) {
            throw new Error(`${piece}: the listing covers ${v} of ${whole.projection.length} vertices. Export the parts again.`);
        }
    });
    return parts;
}

/** Every part of a look as its committed mesh stores it. */
export async function committedParts(study: Study, records: readonly ListedPart[]) {
    const { module, packed } = await committedPieces(study);
    return cutParts(module.pieces, packed, records);
}
