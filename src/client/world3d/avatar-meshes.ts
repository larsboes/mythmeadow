import { mapVec3s, rgb, vertexCount, type Mesh, type Positions, type Vec3 } from "../render/mesh";
import { dyePixel, type AvatarDyes } from "../render/avatar/avatar-signatures";
import { srgbToLinear } from "./color";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/** Packed geometry with one linear RGBA color per vertex, as `Meshes.add` takes it. */
export type ColoredShape = { readonly vertices: Float32Array; readonly indices: Uint32Array; readonly color: Float32Array };

/** Tallest point of a posed model, in model units. Scale every pose of a look by its rest height. */
export function modelHeight(parts: readonly Mesh[]) {
    let top = 0;
    for (const part of parts) for (let o = 1; o < part.vertices.length; o += 3) top = Math.max(top, part.vertices[o]!);
    return top;
}

/**
 * Pack posed avatar parts into one mesh. The model stands on y = 0 and faces +z. `scale` maps model
 * units to world units. Each vertex takes its painted color with the wardrobe dyes applied. With `wash`,
 * the look's UV detail image shades each vertex as in the 2D view, which draws faces and cloth folds;
 * the detail is only as fine as the mesh. The multi-view projection of illustrated looks is not reproduced.
 */
export function avatarShape(parts: readonly Mesh[], scale: number, dyes?: AvatarDyes, wash?: ImageData): ColoredShape {
    return packAvatar(parts, scale, { dyes, wash });
}

/** Posing changes positions and normals but preserves vertex order, dyes and UVs. */
export function posedAvatarShape(parts: readonly Mesh[], scale: number, color: Float32Array): ColoredShape {
    return packAvatar(parts, scale, { color });
}

function packAvatar(parts: readonly Mesh[], scale: number, paint: {
    dyes?: AvatarDyes; wash?: ImageData; color?: Float32Array;
}): ColoredShape {
    const { wash, dyes } = paint;
    const count = parts.reduce((sum, part) => sum + vertexCount(part), 0);
    const indexCount = parts.reduce((sum, part) => sum + part.faces.length, 0);
    const vertices = new Float32Array(count * FLOATS_PER_VERTEX);
    const color = paint.color ?? new Float32Array(count * 4);
    if (color.length !== count * 4) throw new Error("Pose and rest mesh have different vertex counts.");
    const indices = new Uint32Array(indexCount);
    let base = 0;
    let at = 0;
    for (const part of parts) {
        const normals = part.normals ?? faceNormals(part);
        const fallback = rgb(part.color);
        const { vertices: points, vertexColors, paintMasks, detailUVs, faces } = part;
        for (let i = 0; i < vertexCount(part); i++) {
            const o = (base + i) * FLOATS_PER_VERTEX, p = 3 * i, c = (base + i) * 4;
            vertices[o] = points[p]! * scale;
            vertices[o + 1] = points[p + 1]! * scale;
            vertices[o + 2] = points[p + 2]! * scale;
            vertices[o + 4] = normals[p]!;
            vertices[o + 5] = normals[p + 1]!;
            vertices[o + 6] = normals[p + 2]!;
            if (paint.color) continue;
            const r = vertexColors ? vertexColors[p]! : fallback[0];
            const g = vertexColors ? vertexColors[p + 1]! : fallback[1];
            const b = vertexColors ? vertexColors[p + 2]! : fallback[2];
            const dyed: Vec3 = paintMasks && dyes ?
                dyePixel(r, g, b, paintMasks[p]!, paintMasks[p + 1]!, paintMasks[p + 2]!, dyes) : [r, g, b];
            const painted = wash && detailUVs ? washed(dyed, wash, detailUVs[2 * i]!, detailUVs[2 * i + 1]!) : dyed;
            color[c] = srgbToLinear(painted[0]);
            color[c + 1] = srgbToLinear(painted[1]);
            color[c + 2] = srgbToLinear(painted[2]);
            color[c + 3] = 1;
        }
        for (let f = 0; f < faces.length; f += 3) {
            const a = faces[f]!, b = faces[f + 1]!, c = faces[f + 2]!;
            // Shallot culls clockwise faces. Orient each face to agree with its vertex normals.
            const [nx, ny, nz] = cross(points, a, b, c);
            const flip = nx * normals[3 * a]! + ny * normals[3 * a + 1]! + nz * normals[3 * a + 2]! < 0;
            indices[at] = base + a;
            indices[at + 1] = base + (flip ? c : b);
            indices[at + 2] = base + (flip ? b : c);
            at += 3;
        }
        base += vertexCount(part);
    }
    return { vertices, indices, color };
}

/** The detail image's neutral value: a texel of this value leaves the painted color as it is. */
const WASH_NEUTRAL = 128;

/** Shade a color by the detail texel at (u, v), as the 2D rasterizer does per pixel. */
function washed(color: Vec3, wash: ImageData, u: number, v: number): Vec3 {
    const column = Math.min(wash.width - 1, Math.max(0, Math.round(u * wash.width - 0.5)));
    const row = Math.min(wash.height - 1, Math.max(0, Math.round(v * wash.height - 0.5)));
    const at = (row * wash.width + column) * 4;
    const shade = (channel: 0 | 1 | 2) => Math.min(1, color[channel] * wash.data[at + channel]! / WASH_NEUTRAL);
    return [shade(0), shade(1), shade(2)];
}

function faceNormals(part: Mesh): Float64Array {
    const { vertices, faces } = part;
    const sums = new Float64Array(vertices.length);
    for (let f = 0; f < faces.length; f += 3) {
        const a = faces[f]!, b = faces[f + 1]!, c = faces[f + 2]!;
        const n = cross(vertices, a, b, c);
        for (const index of [a, b, c]) for (const axis of [0, 1, 2] as const) sums[3 * index + axis] += n[axis];
    }
    return mapVec3s(sums, (x, y, z) => {
        const length = Math.hypot(x, y, z) || 1;
        return [x / length, y / length, z / length];
    });
}

/** Cross product of the edges from vertex `a` to `b` and to `c` of a packed position stream. */
function cross(points: Positions, a: number, b: number, c: number): Vec3 {
    const ax = points[3 * a]!, ay = points[3 * a + 1]!, az = points[3 * a + 2]!;
    const u0 = points[3 * b]! - ax, u1 = points[3 * b + 1]! - ay, u2 = points[3 * b + 2]! - az;
    const v0 = points[3 * c]! - ax, v1 = points[3 * c + 1]! - ay, v2 = points[3 * c + 2]! - az;
    return [u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0];
}
