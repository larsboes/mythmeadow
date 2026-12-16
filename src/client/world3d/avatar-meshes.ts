import type { Mesh, Vec3 } from "../render/mesh";
import { dyePixel, type AvatarDyes } from "../render/avatar/avatar-signatures";
import { rgb } from "../render/mesh";
import { srgbToLinear } from "./palette";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/** Packed geometry with one linear RGBA color per vertex, as `Meshes.add` takes it. */
export type ColoredShape = { readonly vertices: Float32Array; readonly indices: Uint32Array; readonly color: Float32Array };

/** Tallest point of a posed model, in model units. Scale every pose of a look by its rest height. */
export function modelHeight(parts: readonly Mesh[]) {
    let top = 0;
    for (const part of parts) for (const vertex of part.vertices) top = Math.max(top, vertex[1]);
    return top;
}

/**
 * Pack posed avatar parts into one mesh. The model stands on y = 0 and faces +z. `scale` maps model
 * units to world units. Each vertex takes its painted color with the wardrobe dyes applied; the
 * illustrated texture projection of the 2D views is not reproduced.
 */
export function avatarShape(parts: readonly Mesh[], scale: number, dyes?: AvatarDyes): ColoredShape {
    const count = parts.reduce((sum, part) => sum + part.vertices.length, 0);
    const faces = parts.reduce((sum, part) => sum + part.faces.length, 0);
    const vertices = new Float32Array(count * FLOATS_PER_VERTEX);
    const color = new Float32Array(count * 4);
    const indices = new Uint32Array(faces * 3);
    let base = 0;
    let at = 0;
    for (const part of parts) {
        const normals = part.normals ?? faceNormals(part);
        const fallback = rgb(part.color);
        part.vertices.forEach((point, i) => {
            const o = (base + i) * FLOATS_PER_VERTEX;
            const normal = normals[i]!;
            vertices.set([point[0] * scale, point[1] * scale, point[2] * scale, 0, normal[0], normal[1], normal[2], 0], o);
            const painted = paint(part.vertexColors?.[i] ?? fallback, part.paintMasks?.[i], dyes);
            color.set([srgbToLinear(painted[0]), srgbToLinear(painted[1]), srgbToLinear(painted[2]), 1], (base + i) * 4);
        });
        for (const [a, b, c] of part.faces) {
            // Shallot culls clockwise faces. Orient each face to agree with its vertex normals.
            const flip = dot(cross(part.vertices[a]!, part.vertices[b]!, part.vertices[c]!), normals[a]!) < 0;
            indices.set(flip ? [base + a, base + c, base + b] : [base + a, base + b, base + c], at);
            at += 3;
        }
        base += part.vertices.length;
    }
    return { vertices, indices, color };
}

function paint(color: Vec3, mask: Vec3 | undefined, dyes: AvatarDyes | undefined): Vec3 {
    return mask && dyes ? dyePixel(color[0], color[1], color[2], mask[0], mask[1], mask[2], dyes) : color;
}

function faceNormals(part: Mesh): Vec3[] {
    const sums = part.vertices.map((): [number, number, number] => [0, 0, 0]);
    for (const [a, b, c] of part.faces) {
        const n = cross(part.vertices[a]!, part.vertices[b]!, part.vertices[c]!);
        for (const index of [a, b, c]) for (const axis of [0, 1, 2] as const) sums[index]![axis] += n[axis];
    }
    return sums.map(([x, y, z]) => {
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
