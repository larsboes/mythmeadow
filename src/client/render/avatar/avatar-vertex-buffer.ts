import { faceNormal, rgb, vec3At, type Mesh, type Positions } from "../mesh";

/** Position, normal, tint, paint mask + color flag, and projection point + weight. */
export const avatarVertexStride = 17;

/** Pack the preview mesh without expanding smooth triangles into duplicate vertices. */
export function packAvatarVertices(parts: readonly Mesh[]) {
    let vertexCount = 0;
    let indexCount = 0;
    for (const { vertices, normals, faces } of parts) {
        vertexCount += normals ? vertices.length / 3 : faces.length;
        indexCount += faces.length;
    }
    const vertices = new Float32Array(vertexCount * avatarVertexStride);
    const indices = new Uint32Array(indexCount);
    let nextVertex = 0;
    let nextIndex = 0;

    for (const mesh of parts) {
        const { normals, faces, color, vertexColors, paintMasks, textureVertices, textureWeights, detailUVs } = mesh;
        const tint = rgb(color);
        const three = (list: Positions, index: number) => list.subarray(3 * index, 3 * index + 3);
        const write = (index: number, normal: ArrayLike<number>) => {
            const at = nextVertex++ * avatarVertexStride;
            const position = three(mesh.vertices, index);
            vertices.set(position, at);
            vertices.set(normal, at + 3);
            vertices.set(vertexColors ? three(vertexColors, index) : tint, at + 6);
            if (paintMasks) vertices.set(three(paintMasks, index), at + 9);
            vertices[at + 12] = vertexColors ? 1 : 0;
            // UV paint and projected paint are mutually exclusive. Negative W names
            // the UV mode; nonnegative W remains the original projection weight.
            const uv = detailUVs?.subarray(2 * index, 2 * index + 2);
            vertices.set(uv ?? (textureVertices ? three(textureVertices, index) : position), at + 13);
            vertices[at + 16] = uv ? -1 : paintMasks ? textureWeights?.[index] ?? 1 : 0;
        };
        if (normals) {
            const base = nextVertex;
            for (let i = 0; i < mesh.vertices.length / 3; i++) write(i, three(normals, i));
            for (const index of faces) indices[nextIndex++] = base + index;
        } else {
            // Flat pieces keep distinct vertices at each face so their normals do not get smoothed.
            for (let f = 0; f < faces.length; f += 3) {
                const a = faces[f]!, b = faces[f + 1]!, c = faces[f + 2]!;
                const normal = faceNormal(vec3At(mesh.vertices, a), vec3At(mesh.vertices, b), vec3At(mesh.vertices, c));
                indices[nextIndex++] = nextVertex;
                write(a, normal);
                indices[nextIndex++] = nextVertex;
                write(b, normal);
                indices[nextIndex++] = nextVertex;
                write(c, normal);
            }
        }
    }
    return { vertices, indices };
}
