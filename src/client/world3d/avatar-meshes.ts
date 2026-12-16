import { mapVec3s, vec3At, vertexCount, type Mesh, type Vec3 } from "../render/mesh";
import { dyePixel, type AvatarDyes } from "../render/avatar/avatar-signatures";
import { rgb } from "../render/mesh";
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
    const count = parts.reduce((sum, part) => sum + vertexCount(part), 0);
    const indexCount = parts.reduce((sum, part) => sum + part.faces.length, 0);
    const vertices = new Float32Array(count * FLOATS_PER_VERTEX);
    const color = new Float32Array(count * 4);
    const indices = new Uint32Array(indexCount);
    let base = 0;
    let at = 0;
    for (const part of parts) {
        const normals = part.normals ?? faceNormals(part);
        const fallback = rgb(part.color);
        const { vertices: points, vertexColors, paintMasks, detailUVs, faces } = part;
        for (let i = 0; i < vertexCount(part); i++) {
            const o = (base + i) * FLOATS_PER_VERTEX, p = 3 * i;
            vertices.set([points[p]! * scale, points[p + 1]! * scale, points[p + 2]! * scale, 0,
                normals[p]!, normals[p + 1]!, normals[p + 2]!, 0], o);
            const dyed = paint(vertexColors ? vec3At(vertexColors, i) : fallback, paintMasks && vec3At(paintMasks, i), dyes);
            const painted = wash && detailUVs ? washed(dyed, wash, detailUVs[2 * i]!, detailUVs[2 * i + 1]!) : dyed;
            color.set([srgbToLinear(painted[0]), srgbToLinear(painted[1]), srgbToLinear(painted[2]), 1], (base + i) * 4);
        }
        for (let f = 0; f < faces.length; f += 3) {
            const a = faces[f]!, b = faces[f + 1]!, c = faces[f + 2]!;
            // Shallot culls clockwise faces. Orient each face to agree with its vertex normals.
            const flip = dot(cross(vec3At(points, a), vec3At(points, b), vec3At(points, c)), vec3At(normals, a)) < 0;
            indices.set(flip ? [base + a, base + c, base + b] : [base + a, base + b, base + c], at);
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

function paint(color: Vec3, mask: Vec3 | undefined, dyes: AvatarDyes | undefined): Vec3 {
    return mask && dyes ? dyePixel(color[0], color[1], color[2], mask[0], mask[1], mask[2], dyes) : color;
}

function faceNormals(part: Mesh): Float64Array {
    const { vertices, faces } = part;
    const sums = new Float64Array(vertices.length);
    for (let f = 0; f < faces.length; f += 3) {
        const a = faces[f]!, b = faces[f + 1]!, c = faces[f + 2]!;
        const n = cross(vec3At(vertices, a), vec3At(vertices, b), vec3At(vertices, c));
        for (const index of [a, b, c]) for (const axis of [0, 1, 2] as const) sums[3 * index + axis] += n[axis];
    }
    return mapVec3s(sums, (x, y, z) => {
        const length = Math.hypot(x, y, z) || 1;
        return [x / length, y / length, z / length];
    });
}

function cross(a: Vec3, b: Vec3, c: Vec3): Vec3 {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

function dot(a: Vec3, b: Vec3) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
