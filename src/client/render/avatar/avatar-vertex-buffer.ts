import { faceNormal, rgb, vec3At, type Mesh, type Positions } from "../mesh";

/** Position, normal, tint, then the paint flag and the detail UV. A U of -1 marks a vertex without UVs. */
export const avatarVertexStride = 12;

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
        const { normals, faces, color, vertexColors, detailUVs } = mesh;
        const tint = rgb(color);
        const three = (list: Positions, index: number) => list.subarray(3 * index, 3 * index + 3);
        const write = (index: number, normal: ArrayLike<number>) => {
            const at = nextVertex++ * avatarVertexStride;
            vertices.set(three(mesh.vertices, index), at);
            vertices.set(normal, at + 3);
            vertices.set(vertexColors ? three(vertexColors, index) : tint, at + 6);
            vertices[at + 9] = vertexColors ? 1 : 0;
            if (detailUVs) vertices.set(detailUVs.subarray(2 * index, 2 * index + 2), at + 10);
            else vertices[at + 10] = -1;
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
