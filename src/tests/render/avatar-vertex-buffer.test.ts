import { expect, test } from "bun:test";
import { avatarFaces } from "../../client/render/avatar/avatar-raster";
import { avatarVertexStride, packAvatarVertices } from "../../client/render/avatar/avatar-vertex-buffer";
import { packFaces, packVec3s, type Mesh, type Triangle, type Vec3 } from "../../client/render/mesh";

const vertices: Vec3[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
const faces: Triangle[] = [[0, 1, 2], [0, 3, 1]];

test("indexed preview preserves vertex attributes, triangle order, and flat normals", () => {
    const flat: Mesh = { color: "#123456", vertices: packVec3s(vertices), faces: packFaces(faces) };
    const smooth: Mesh = {
        ...flat,
        normals: packVec3s(vertices.map(() => [0, 1, 0])),
        vertexColors: packVec3s(vertices.map((_, i) => [i / 4, .5, .25])),
        paintMasks: packVec3s(vertices.map(() => [.2, .3, .4])),
        detailUVs: Float64Array.of(.1, .2, .3, .4, .5, .6, .7, .8),
    };
    const meshes = [smooth, flat, { ...smooth, detailUVs: undefined }];
    const packed = packAvatarVertices(meshes);
    expect(packed.vertices.length / avatarVertexStride).toBe(14);
    expect([...packed.indices]).toEqual([0, 1, 2, 0, 3, 1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 10, 13, 11]);
    const previous = avatarFaces(meshes).flatMap(face => face.vertices.flatMap((position, i) => [
        ...position,
        ...face.normals[i]!,
        ...(face.vertexColors?.[i] ?? face.color),
        Number(Boolean(face.vertexColors)),
        ...(face.detailUVs?.[i] ?? [-1, 0]),
    ]));
    const expanded = Array.from(packed.indices).flatMap(i => [...packed.vertices.subarray(i * avatarVertexStride, (i + 1) * avatarVertexStride)]);
    expect(expanded).toEqual(previous.map(Math.fround));
});

test("an unloaded preview has no vertices or indices", () => {
    const packed = packAvatarVertices([]);
    expect(packed.vertices.length).toBe(0);
    expect(packed.indices.length).toBe(0);
});
