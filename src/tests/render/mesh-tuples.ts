import { unpackVec3s, type Positions, type Triangle, type UV, type Vec3 } from "../../client/render/mesh";

/** Tuples of a packed stream of 3-vectors, for assertions. */
export function v3(list: Positions): Vec3[];
export function v3(list: Positions | undefined): Vec3[] | undefined;
export function v3(list: Positions | undefined) {
    return list && unpackVec3s(list);
}

/** Tuples of a packed UV stream, for assertions. */
export function uv2(list: Float64Array): UV[];
export function uv2(list: Float64Array | undefined): UV[] | undefined;
export function uv2(list: Float64Array | undefined) {
    return list && Array.from({ length: list.length / 2 }, (_, i): UV => [list[2 * i]!, list[2 * i + 1]!]);
}

/** Triangles of a packed index stream, for assertions. */
export function tris(faces: Uint16Array | Uint32Array): Triangle[] {
    return Array.from({ length: faces.length / 3 }, (_, i): Triangle => [faces[3 * i]!, faces[3 * i + 1]!, faces[3 * i + 2]!]);
}

/** Plain numbers of a packed scalar stream, for assertions. */
export function n1(list: Float64Array): number[];
export function n1(list: Float64Array | undefined): number[] | undefined;
export function n1(list: Float64Array | undefined) {
    return list && Array.from(list);
}
