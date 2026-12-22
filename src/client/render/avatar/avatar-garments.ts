/**
 * Fit a garment file to its wearer and assemble a look from parts (#32 modular prototype).
 *
 * A garment file (scripts/build-avatar-garments.ts) holds the neutral geometry with skin weights and, per wearer,
 * a finish: `_<CHARACTER>_OFFSET`, `_NORMAL` and `_COLOR`. Fitting applies the figure field for the wearer, then
 * the finish. Without a finish, the field alone fits the part, its normals turn with the field and it keeps the
 * neutral paint. A trim whose topology follows the figure is stored as the owner's bake (`base: "owner"`); another
 * wearer gets the field's difference between the two figures.
 */
import { concatBytes, packParts, positionScale, readGlb, type PackedPart } from "./avatar-glb";
import { figureNormal, figureOf, figurePoint } from "./avatar-figure";
import type { Vec3 } from "../mesh";

type Shape = Readonly<Record<string, unknown>>;
type Skinned = PackedPart & { joints: Uint8Array; weights: Uint8Array };
/** How a garment was fitted: its wearer's finish, the field alone, or the owner's bake. */
type Fit = "finish" | "field" | "owner" | "owner field";

/** Fit one garment file to a wearer with these recipe shapes. */
export function fitGarment(file: Uint8Array, character: string, wearer: Shape, owner: Shape): Skinned & { piece: string; fit: Fit } {
    const { streams, indices, extras } = readGlb(file);
    const field = extras.field as string, base = extras.base as "neutral" | "owner";
    const key = character.toUpperCase();
    const own = base === "owner" && extras.owner === character;
    const offset = streams.get(`_${key}_OFFSET`);
    const fit: Fit = base === "owner" ? (own ? "owner" : "owner field") : offset ? "finish" : "field";
    const rest = new Float32Array(streams.get("POSITION")!.buffer);
    const restNormals = new Int8Array(streams.get("NORMAL")!.buffer);
    const n = rest.length / 3;
    const positions = new Int16Array(3 * n);
    const normals = fit === "finish" ? new Int8Array(streams.get(`_${key}_NORMAL`)!.buffer) : new Int8Array(3 * n);
    const deltas = offset && new Int16Array(offset.buffer);
    const figure = figureOf(wearer), source = figureOf(owner);
    for (let i = 0; i < n; i++) {
        const p: Vec3 = [rest[3 * i]!, rest[3 * i + 1]!, rest[3 * i + 2]!];
        let moved: Vec3 = p;
        if (fit === "finish" || fit === "field") moved = figurePoint(p, field, figure);
        else if (fit === "owner field") {
            // The owner's bake already carries the owner's figure: swap it for the wearer's.
            const to = figurePoint(p, field, figure), from = figurePoint(p, field, source);
            moved = [p[0] + to[0] - from[0], p[1] + to[1] - from[1], p[2] + to[2] - from[2]];
        }
        for (let a = 0; a < 3; a++) positions[3 * i + a] = Math.round(moved[a]! * positionScale) + (deltas ? deltas[3 * i + a]! : 0);
        if (fit === "finish") continue;
        const restNormal: Vec3 = [restNormals[3 * i]! / 127, restNormals[3 * i + 1]! / 127, restNormals[3 * i + 2]! / 127];
        const turned = fit === "field" ? figureNormal(p, restNormal, field, figure) : restNormal;
        for (let a = 0; a < 3; a++) normals[3 * i + a] = fit === "field" ? Math.round(turned[a]! * 127) : restNormals[3 * i + a]!;
    }
    return {
        piece: extras.piece as string, fit, positions, normals,
        colors: fit === "finish" ? streams.get(`_${key}_COLOR`)! : streams.get("COLOR_0")!,
        dyes: streams.get("_DYE")!, faces: indices, projection: streams.get("_PROJECTION")!,
        uvs: new Uint16Array(streams.get("TEXCOORD_0")!.buffer),
        joints: streams.get("JOINTS_0")!, weights: streams.get("WEIGHTS_0")!,
    };
}

export type PartRecord = { slug: string; piece: string; hairTrim: boolean; triangles: number };

/**
 * Join a look's parts into its pieces, in the record order of today's export, with each garment replaced by its
 * fitted file. Returns the packed pieces, their joints and weights, the body's hair-trim ranges and each garment's fit.
 */
export function assemble(pieces: readonly string[], records: readonly PartRecord[], parts: ReadonlyMap<string, Skinned>,
    garments: ReadonlyMap<string, Skinned & { fit: Fit }> = new Map()) {
    const chosen = (slug: string) => garments.get(slug) ?? parts.get(slug)!;
    const of = (piece: string) => records.filter(r => r.piece === piece).map(r => chosen(r.slug));
    let triangles = 0;
    const hairTrim: [number, number][] = [];
    for (const record of records.filter(r => r.piece === "body")) {
        if (record.hairTrim) hairTrim.push([triangles, triangles + record.triangles]);
        triangles += chosen(record.slug).faces.length / 3;
    }
    return {
        packed: Object.fromEntries(pieces.map(piece => [piece, packParts(of(piece))])),
        skins: Object.fromEntries(pieces.map(piece => [piece, {
            joints: concatBytes(of(piece).map(p => p.joints)), weights: concatBytes(of(piece).map(p => p.weights)),
        }])),
        hairTrim,
        fits: Object.fromEntries([...garments].map(([slug, g]) => [slug, g.fit])),
    };
}
