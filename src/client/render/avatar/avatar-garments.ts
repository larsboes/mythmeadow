/**
 * Fit a garment file to its wearer and assemble a look from parts (#1).
 *
 * A garment file (scripts/avatar-parts/build-garments.ts) holds the neutral geometry with skin weights and, per wearer,
 * a finish: `_<CHARACTER>_OFFSET`, `_NORMAL` and `_COLOR`. Fitting applies the figure field for the wearer, then
 * the finish. Without a finish, the field alone fits the part, its normals turn with the field and it keeps the
 * neutral paint. A trim whose topology follows the figure is stored as the owner's bake (`base: "owner"`); another
 * wearer gets the field's difference between the two figures. All wearers share the triangles of the file, and a tiny one
 * can collapse to a line on a smaller figure. Such a triangle has no direction, so the fit leaves it out.
 */
import type { LookPart } from "./avatar-cast";
import { concatBytes, packParts, positionScale, readGlb, type PackedPart } from "./avatar-glb";
import { figureNormal, figureOf, figurePoint } from "./avatar-figure";
import type { Vec3 } from "../mesh";

/** Checked-in part files: `garments/<pattern>/`, `own/<character>/` and the module of each look in `looks/`. */
export const partsRoot = "art/characters/parts";

type Shape = Readonly<Record<string, unknown>>;
/** A part with its file's weights. `formula` marks one that keeps the formula rig (scripts/avatar-parts/weights.ts). */
export type Skinned = PackedPart & { joints: Uint8Array; weights: Uint8Array; formula?: boolean };
/** How a garment was fitted: its wearer's finish, the field alone, or the owner's bake. */
export type Fit = "finish" | "field" | "owner" | "owner field";

/** The triangles with an area at these positions. */
function solidFaces(positions: Int16Array, faces: Uint16Array) {
    const out = new Uint16Array(faces.length);
    let n = 0;
    for (let f = 0; f < faces.length; f += 3) {
        const a = 3 * faces[f]!, b = 3 * faces[f + 1]!, c = 3 * faces[f + 2]!;
        const ux = positions[b]! - positions[a]!, uy = positions[b + 1]! - positions[a + 1]!, uz = positions[b + 2]! - positions[a + 2]!;
        const vx = positions[c]! - positions[a]!, vy = positions[c + 1]! - positions[a + 1]!, vz = positions[c + 2]! - positions[a + 2]!;
        if (uy * vz === uz * vy && uz * vx === ux * vz && ux * vy === uy * vx) continue;
        out[n++] = faces[f]!;
        out[n++] = faces[f + 1]!;
        out[n++] = faces[f + 2]!;
    }
    return out.slice(0, n);
}

/** Fit one garment file to a wearer with these recipe shapes. */
export function fitGarment(file: Uint8Array, character: string, wearer: Shape, owner: Shape): Skinned & { piece: string; fit: Fit } {
    const { stream, has, indices, extras } = readGlb(file);
    const field = extras.field as string, base = extras.base as "neutral" | "owner";
    const key = character.toUpperCase();
    const own = base === "owner" && extras.owner === character;
    const offset = has(`_${key}_OFFSET`) ? stream(`_${key}_OFFSET`) : undefined;
    const fit: Fit = base === "owner" ? (own ? "owner" : "owner field") : offset ? "finish" : "field";
    const rest = new Float32Array(stream("POSITION").buffer);
    const restNormals = new Int8Array(stream("NORMAL").buffer);
    const n = rest.length / 3;
    const positions = new Int16Array(3 * n);
    const normals = fit === "finish" ? new Int8Array(stream(`_${key}_NORMAL`).buffer) : new Int8Array(3 * n);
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
        colors: stream(fit === "finish" ? `_${key}_COLOR` : "COLOR_0"),
        dyes: stream("_DYE"), faces: solidFaces(positions, indices), projection: stream("_PROJECTION"),
        uvs: new Uint16Array(stream("TEXCOORD_0").buffer),
        joints: stream("JOINTS_0"), weights: stream("WEIGHTS_0"),
    };
}

/**
 * Join a look's fitted parts into its pieces, in row order. Returns the packed pieces, their joints and weights, the
 * pieces that keep the formula rig (any of their parts does) and the body's hair-trim ranges.
 */
export function assemble(rows: readonly Omit<LookPart, "url">[], parts: ReadonlyMap<string, Skinned>) {
    const pieces = [...new Set(rows.map(row => row.piece))];
    const of = (piece: string) => rows.filter(row => row.piece === piece).map(row => parts.get(row.slug)!);
    let triangles = 0;
    const hairTrim: [number, number][] = [];
    for (const { slug, hairTrim: trim } of rows.filter(row => row.piece === "body")) {
        const count = parts.get(slug)!.faces.length / 3;
        if (trim) hairTrim.push([triangles, triangles + count]);
        triangles += count;
    }
    return {
        packed: Object.fromEntries(pieces.map(piece => [piece, packParts(of(piece))])),
        skins: Object.fromEntries(pieces.map(piece => [piece, {
            joints: concatBytes(of(piece).map(p => p.joints)), weights: concatBytes(of(piece).map(p => p.weights)),
        }])),
        formula: new Set(pieces.filter(piece => of(piece).some(p => p.formula))),
        hairTrim,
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
