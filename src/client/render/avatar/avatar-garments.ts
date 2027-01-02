/**
 * Fit a garment file to its wearer and assemble a look from parts (#1 modular prototype).
 *
 * A garment file (scripts/build-avatar-garments.ts) holds the neutral geometry with skin weights and, per wearer,
 * a finish: `_<CHARACTER>_OFFSET`, `_NORMAL` and `_COLOR`. Fitting applies the figure field for the wearer, then
 * the finish. Without a finish, the field alone fits the part, its normals turn with the field and it keeps the
 * neutral paint. A trim whose topology follows the figure is stored as the owner's bake (`base: "owner"`); another
 * wearer gets the field's difference between the two figures.
 */
import type { Study } from "./avatar-cast";
import { concatBytes, packParts, positionScale, readGlb, readPacked, type PackedPart } from "./avatar-glb";
import { pieceBinding, weigh } from "./avatar-weights";
import { figureNormal, figureOf, figurePoint } from "./avatar-figure";
import type { Vec3 } from "../mesh";

/** Checked-in part files: `garments/<pattern>/`, and the part listing of each look in `looks/<look>.json`. */
export const partsRoot = "art/characters/parts";

type Shape = Readonly<Record<string, unknown>>;
/** A part with its file's weights. `formula` marks one that keeps the formula rig (avatar-weights.ts). */
type Skinned = PackedPart & { joints: Uint8Array; weights: Uint8Array; formula?: boolean };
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
        piece: extras.piece as string, fit, formula: extras.formula === true, positions, normals,
        colors: fit === "finish" ? streams.get(`_${key}_COLOR`)! : streams.get("COLOR_0")!,
        dyes: streams.get("_DYE")!, faces: indices, projection: streams.get("_PROJECTION")!,
        uvs: new Uint16Array(streams.get("TEXCOORD_0")!.buffer),
        joints: streams.get("JOINTS_0")!, weights: streams.get("WEIGHTS_0")!,
    };
}

/** One row of a look's part listing, in the export order of scripts/character/export_parts.py. */
export type PartRecord = { name: string; slug: string; piece: string; role: string; hairTrim: boolean; vertices: number; triangles: number };

/** Cut today's joined pieces into the listed parts. A piece holds its parts in listing order. */
export function cutParts(names: readonly string[], packed: readonly Uint8Array[], records: readonly PartRecord[]) {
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

/**
 * The parts that a look does not take from its pattern's garments: head, hair, arms and bare legs, with their weights.
 * They are cuts of today's mesh, so they match it exactly.
 */
export function ownParts(study: Study, today: ReadonlyMap<string, PackedPart>, records: readonly PartRecord[], worn: ReadonlySet<string>) {
    return new Map(records.filter(r => !worn.has(r.slug)).map(({ slug, piece }) => {
        const part = today.get(slug)!;
        return [slug, { ...part, ...weigh(part, pieceBinding(study, piece), study.recipe.joints) }] as const;
    }));
}

/**
 * Join a look's parts into its pieces, in the record order of today's export, with each garment replaced by its
 * fitted file. Returns the packed pieces, their joints and weights, the pieces that keep the formula rig (any of
 * their parts does), the body's hair-trim ranges and each garment's fit.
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
        formula: new Set(pieces.filter(piece => of(piece).some(p => p.formula))),
        hairTrim,
        fits: Object.fromEntries([...garments].map(([slug, g]) => [slug, g.fit])),
    };
}

/**
 * Hidden zones: a garment hides the skin it covers, so a skin part made for another outfit cannot show through it.
 * Boots hide leg skin below their shaft top, less an overlap. A skin triangle that crosses that line stays, and its
 * corners below the line rise to it, so a coarse leg ring cannot reach out through the shaft.
 */
const hides: Readonly<Record<string, { skin: string; overlap: number }>> = { boot: { skin: "leg", overlap: 0 } };

/** Drop a skin part's triangles that lie wholly inside the covering garments' zones, and lift the rest out of them. */
export function hideCovered<T extends PackedPart & { joints: Uint8Array; weights: Uint8Array }>(
    skin: T, binding: string, covers: readonly (PackedPart & { binding: string })[]): T {
    const zones = covers.filter(c => hides[c.binding]?.skin === binding);
    if (!zones.length) return skin;
    let top = -Infinity;
    for (const c of zones) for (let i = 1; i < c.positions.length; i += 3) top = Math.max(top, c.positions[i]!);
    const limit = top - hides[zones[0]!.binding]!.overlap * positionScale;
    const keep: number[] = [];
    for (let f = 0; f < skin.faces.length; f += 3) {
        const corners = [skin.faces[f]!, skin.faces[f + 1]!, skin.faces[f + 2]!];
        if (corners.some(v => skin.positions[3 * v + 1]! >= limit)) keep.push(...corners);
    }
    const used = [...new Set(keep)].sort((a, b) => a - b);
    const remap = new Map(used.map((v, i) => [v, i]));
    const pick = <A extends Int16Array | Int8Array | Uint8Array | Uint16Array>(a: A, width: number): A => {
        const out = new (a.constructor as new (length: number) => A)(used.length * width);
        used.forEach((v, i) => out.set(a.subarray(width * v, width * v + width) as unknown as ArrayLike<number>, i * width));
        return out;
    };
    const positions = pick(skin.positions, 3);
    for (let i = 1; i < positions.length; i += 3) positions[i] = Math.max(positions[i]!, limit);
    return {
        ...skin, positions, normals: pick(skin.normals, 3), colors: pick(skin.colors, 3),
        dyes: pick(skin.dyes, 3), projection: pick(skin.projection, 1), uvs: pick(skin.uvs, 2),
        joints: pick(skin.joints, 4), weights: pick(skin.weights, 4), faces: Uint16Array.from(keep, v => remap.get(v)!),
    };
}
