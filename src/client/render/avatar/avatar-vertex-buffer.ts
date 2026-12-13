import { faceNormal, rgb, type Mesh, type Vec3 } from "../mesh";

/** Position, normal, tint, paint mask + color flag, and projection point + weight. */
export const avatarVertexStride = 17;

/** Pack the preview mesh without expanding smooth triangles into duplicate vertices. */
export function packAvatarVertices(parts: readonly Mesh[]) {
    let vertexCount = 0;
    let indexCount = 0;
    for (const { vertices, normals, faces } of parts) {
        vertexCount += normals ? vertices.length : faces.length * 3;
        indexCount += faces.length * 3;
    }
    const vertices = new Float32Array(vertexCount * avatarVertexStride);
    const indices = new Uint32Array(indexCount);
    let nextVertex = 0;
    let nextIndex = 0;

    for (const mesh of parts) {
        const { normals, faces, color, vertexColors, paintMasks, textureVertices, textureWeights } = mesh;
        const tint = rgb(color);
        const write = (index: number, normal: Vec3) => {
            const at = nextVertex++ * avatarVertexStride;
            const position = mesh.vertices[index]!;
            vertices.set(position, at);
            vertices.set(normal, at + 3);
            vertices.set(vertexColors?.[index] ?? tint, at + 6);
            if (paintMasks) vertices.set(paintMasks[index]!, at + 9);
            vertices[at + 12] = vertexColors ? 1 : 0;
            // UV paint and projected paint are mutually exclusive. Negative W names
            // the UV mode; nonnegative W remains the original projection weight.
            const uv = mesh.detailUVs?.[index];
            vertices.set(uv ?? textureVertices?.[index] ?? position, at + 13);
            vertices[at + 16] = uv ? -1 : paintMasks ? textureWeights?.[index] ?? 1 : 0;
        };
        if (normals) {
            const base = nextVertex;
            for (let i = 0; i < mesh.vertices.length; i++) write(i, normals[i]!);
            for (const [a, b, c] of faces) {
                indices[nextIndex++] = base + a;
                indices[nextIndex++] = base + b;
                indices[nextIndex++] = base + c;
            }
        } else {
            // Flat pieces keep distinct vertices at each face so their normals do not get smoothed.
            for (const [a, b, c] of faces) {
                const normal = faceNormal(mesh.vertices[a]!, mesh.vertices[b]!, mesh.vertices[c]!);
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
