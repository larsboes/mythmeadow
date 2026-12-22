/**
 * Assemble a fitted look from its skinned part files (#32 prototype, dev only; see avatar-parts-switch.ts).
 *
 * The parts of each piece join in manifest order into the same packed bytes as the committed `.mesh`,
 * so the look decodes exactly as today's and every later step (tailoring, dyes, shoes) runs unchanged.
 * Each decoded piece also carries its parts' joints and weights for `poseKit`.
 */
import { concatBytes, packParts, readPartGlb } from "./avatar-glb";
import { decodeLook } from "./avatar-mesh-codec";
import type { MeshModule } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";

type PartRecord = { slug: string; piece: string; hairTrim: boolean; triangles: number };

/** The part files of a look, or undefined when the look has no export under avatar-review/. */
export async function loadPartsLook(key: string, module: MeshModule): Promise<FittedMesh[] | undefined> {
    const base = `/avatar-review/parts/${key}/`;
    const listing = await fetch(`${base}parts/parts.json`);
    // The dev server answers a missing file with its index page, so check the type as well as the status.
    if (!listing.ok || !listing.headers.get("content-type")?.includes("json")) return undefined;
    const { parts: records } = await listing.json() as { parts: PartRecord[] };
    const files = await Promise.all(records.map(async ({ slug }) => {
        const response = await fetch(`${base}glb/${slug}.glb`);
        if (!response.ok) throw new Error(`Part ${slug}: HTTP ${response.status}`);
        return readPartGlb(new Uint8Array(await response.arrayBuffer()));
    }));
    const byPiece = (piece: string) => files.filter((_, i) => records[i]!.piece === piece);
    const packed = Object.fromEntries(module.pieces.map(piece => [piece, packParts(byPiece(piece))]));
    const kit = decodeLook(packed);
    // Ties in the body leave with the outfit hair: their triangle ranges follow the joined order.
    let triangles = 0;
    const trim: [number, number][] = [];
    for (const record of records.filter(r => r.piece === "body")) {
        if (record.hairTrim) trim.push([triangles, triangles + record.triangles]);
        triangles += record.triangles;
    }
    if (trim.length) kit[0]!.hairTrim = trim;
    return kit.map(part => {
        const parts = byPiece(part.panel ?? part.binding!);
        const joints = concatBytes(parts.map(p => p.joints)), weights = concatBytes(parts.map(p => p.weights));
        if (weights.length !== 4 * part.vertices.length / 3) throw new Error(`${key}: weights do not match ${part.panel ?? part.binding}`);
        return { ...part, joints, weights };
    });
}
