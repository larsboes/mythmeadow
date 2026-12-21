/**
 * Write and read one skinned avatar part as binary glTF (#32 prototype).
 *
 * The part keeps the exporter's packed values (see `pack()` in scripts/export-avatar-mesh.py) so that
 * reading it back restores the exact packed bytes. POSITION is float, holding the 16-bit fixed point
 * exactly. NORMAL is normalized BYTE under KHR_mesh_quantization. COLOR_0 is the vertex paint, `_DYE` the
 * dye masks and `_PROJECTION` the legacy projection weight. Vertex attributes narrower than four bytes
 * use a four-byte stride, as glTF requires.
 */
import type { Joint } from "./skeleton";

/** One packed part as written by scripts/character/export_parts.py. */
export type PackedPart = {
    positions: Int16Array; normals: Int8Array; colors: Uint8Array; dyes: Uint8Array;
    faces: Uint16Array; projection: Uint8Array; uvs: Uint16Array;
};

export const positionScale = 8192;
const uvTag = "UV01";

/** Split the bytes of `pack([layer])` into its streams. */
export function readPacked(bytes: Uint8Array): PackedPart {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = view.getUint32(0, true), t = view.getUint32(4, true);
    let at = 8;
    const take = <T>(make: (buffer: ArrayBuffer, offset: number, length: number) => T, length: number, size: number) => {
        // Copy so that typed views of any width start aligned.
        const copy = new Uint8Array(bytes.subarray(at, at + length * size)).buffer;
        at += length * size;
        return make(copy, 0, length);
    };
    const part: PackedPart = {
        positions: take((b, o, l) => new Int16Array(b, o, l), 3 * n, 2),
        normals: take((b, o, l) => new Int8Array(b, o, l), 3 * n, 1),
        colors: take((b, o, l) => new Uint8Array(b, o, l), 3 * n, 1),
        dyes: take((b, o, l) => new Uint8Array(b, o, l), 3 * n, 1),
        faces: take((b, o, l) => new Uint16Array(b, o, l), 3 * t, 2),
        projection: take((b, o, l) => new Uint8Array(b, o, l), n, 1),
        uvs: new Uint16Array(0),
    };
    const tag = String.fromCharCode(...bytes.subarray(at, at + 4));
    if (tag !== uvTag) throw new Error("A fitted part needs UVs");
    at += 4;
    part.uvs = take((b, o, l) => new Uint16Array(b, o, l), 2 * n, 2);
    if (at !== bytes.length) throw new Error("Trailing bytes after a packed part");
    return part;
}

/** Join packed parts in order into one packed piece, as `pack(layers)` does. */
export function packParts(parts: readonly PackedPart[]): Uint8Array {
    const n = parts.reduce((sum, p) => sum + p.projection.length, 0);
    const t = parts.reduce((sum, p) => sum + p.faces.length / 3, 0);
    const chunks: Uint8Array[] = [];
    const header = new DataView(new ArrayBuffer(8));
    header.setUint32(0, n, true);
    header.setUint32(4, t, true);
    chunks.push(new Uint8Array(header.buffer));
    const bytesOf = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (const key of ["positions", "normals", "colors", "dyes"] as const) for (const p of parts) chunks.push(bytesOf(p[key]));
    let cursor = 0;
    for (const p of parts) {
        chunks.push(bytesOf(p.faces.map(i => i + cursor)));
        cursor += p.projection.length;
    }
    for (const p of parts) chunks.push(p.projection);
    chunks.push(new TextEncoder().encode(uvTag));
    for (const p of parts) chunks.push(bytesOf(p.uvs));
    // A plain copy: a Node Buffer can share a pooled ArrayBuffer with unrelated data.
    return new Uint8Array(Buffer.concat(chunks));
}

/** A part ready for glTF: packed streams plus four joints and weights per vertex. */
export type SkinnedPart = PackedPart & { name: string; joints: Uint8Array; weights: Uint8Array };

const FLOAT = 5126, BYTE = 5120, UBYTE = 5121, USHORT = 5123;

/** Write one skinned part with its skeleton. Joints sit at their rest heads; inverse binds undo that offset. */
export function writeGlb(part: SkinnedPart, skeleton: readonly Joint[], extras: Record<string, unknown>): Uint8Array {
    const chunks: Uint8Array[] = [];
    const views: object[] = [];
    const accessors: object[] = [];
    let length = 0;
    const view = (bytes: Uint8Array, stride?: number, target?: number) => {
        views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(stride ? { byteStride: stride } : {}), ...(target ? { target } : {}) });
        chunks.push(bytes);
        length += bytes.length;
        const pad = (4 - length % 4) % 4;
        if (pad) { chunks.push(new Uint8Array(pad)); length += pad; }
        return views.length - 1;
    };
    /** Spread `width`-byte elements to a four-byte stride. */
    const strided = (source: Uint8Array, width: number) => {
        const count = source.length / width;
        const out = new Uint8Array(count * 4);
        for (let i = 0; i < count; i++) out.set(source.subarray(i * width, i * width + width), i * 4);
        return out;
    };
    const accessor = (bufferView: number, componentType: number, count: number, type: string, more: object = {}) => {
        accessors.push({ bufferView, componentType, count, type, ...more });
        return accessors.length - 1;
    };
    const n = part.projection.length;
    const positions = Float32Array.from(part.positions, v => v / positionScale);
    const min = [0, 1, 2].map(axis => Math.min(...positions.filter((_, i) => i % 3 === axis)));
    const max = [0, 1, 2].map(axis => Math.max(...positions.filter((_, i) => i % 3 === axis)));
    const raw = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    const ARRAY = 34962, ELEMENTS = 34963;
    const attributes = {
        POSITION: accessor(view(raw(positions), undefined, ARRAY), FLOAT, n, "VEC3", { min, max }),
        NORMAL: accessor(view(strided(raw(part.normals), 3), 4, ARRAY), BYTE, n, "VEC3", { normalized: true }),
        TEXCOORD_0: accessor(view(raw(part.uvs), undefined, ARRAY), USHORT, n, "VEC2", { normalized: true }),
        COLOR_0: accessor(view(strided(part.colors, 3), 4, ARRAY), UBYTE, n, "VEC3", { normalized: true }),
        JOINTS_0: accessor(view(part.joints, undefined, ARRAY), UBYTE, n, "VEC4"),
        WEIGHTS_0: accessor(view(part.weights, undefined, ARRAY), UBYTE, n, "VEC4", { normalized: true }),
        _DYE: accessor(view(strided(part.dyes, 3), 4, ARRAY), UBYTE, n, "VEC3", { normalized: true }),
        _PROJECTION: accessor(view(strided(part.projection, 1), 4, ARRAY), UBYTE, n, "SCALAR", { normalized: true }),
    };
    const indices = accessor(view(raw(part.faces), undefined, ELEMENTS), USHORT, part.faces.length, "SCALAR");
    // Column-major translation by the negated rest head.
    const binds = new Float32Array(16 * skeleton.length);
    skeleton.forEach(({ head }, j) => {
        binds.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -head[0], -head[1], -head[2], 1], 16 * j);
    });
    const inverseBindMatrices = accessor(view(raw(binds)), FLOAT, skeleton.length, "MAT4");
    const index = (name: string) => skeleton.findIndex(j => j.name === name) + 1;
    const nodes = [
        { name: part.name, mesh: 0, skin: 0 },
        ...skeleton.map(({ name, parent, head }) => {
            const base = parent ? skeleton.find(j => j.name === parent)!.head : [0, 0, 0];
            const children = skeleton.flatMap((j, i) => j.parent === name ? [i + 1] : []);
            return { name, translation: head.map((v, i) => v - base[i]!), ...(children.length ? { children } : {}) };
        }),
    ];
    const json = {
        asset: { version: "2.0", generator: "Mythmeadow scripts/export-avatar-parts.ts" },
        extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"],
        scene: 0, scenes: [{ nodes: [0, index("root")] }], nodes,
        meshes: [{ name: part.name, primitives: [{ attributes, indices, material: 0 }] }],
        materials: [{ name: "vertex paint", pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } }],
        skins: [{ joints: skeleton.map((_, j) => j + 1), inverseBindMatrices, skeleton: index("root") }],
        accessors, bufferViews: views, buffers: [{ byteLength: length }], extras,
    };
    const text = new TextEncoder().encode(JSON.stringify(json));
    const jsonPad = (4 - text.length % 4) % 4;
    const jsonChunk = Buffer.concat([text, new Uint8Array(jsonPad).fill(0x20)]);
    const bin = Buffer.concat(chunks);
    const header = new DataView(new ArrayBuffer(20));
    const total = 12 + 8 + jsonChunk.length + 8 + bin.length;
    header.setUint32(0, 0x46546c67, true); header.setUint32(4, 2, true); header.setUint32(8, total, true);
    header.setUint32(12, jsonChunk.length, true); header.setUint32(16, 0x4e4f534a, true);
    const binHeader = new DataView(new ArrayBuffer(8));
    binHeader.setUint32(0, bin.length, true); binHeader.setUint32(4, 0x004e4942, true);
    return new Uint8Array(Buffer.concat([new Uint8Array(header.buffer), jsonChunk, new Uint8Array(binHeader.buffer), bin]));
}

type Json = {
    accessors: { bufferView: number; count: number }[];
    bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[];
    meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
};

/** Read a part written by {@link writeGlb} back to its packed streams, joints and weights. */
export function readGlb(file: Uint8Array): SkinnedPart {
    const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const jsonLength = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jsonLength))) as Json & { nodes: { name: string }[] };
    const bin = file.subarray(20 + jsonLength + 8);
    const elements = (accessor: number, width: number) => {
        const { bufferView, count } = json.accessors[accessor]!;
        const { byteOffset, byteLength, byteStride } = json.bufferViews[bufferView]!;
        const source = bin.subarray(byteOffset, byteOffset + byteLength);
        // Copy into a fresh buffer: a Node Buffer's slice() shares its pool.
        if (!byteStride || byteStride === width) return new Uint8Array(source);
        const out = new Uint8Array(count * width);
        for (let i = 0; i < count; i++) out.set(source.subarray(i * byteStride, i * byteStride + width), i * width);
        return out;
    };
    const { attributes, indices } = json.meshes[0]!.primitives[0]!;
    const floats = new Float32Array(elements(attributes.POSITION!, 12).buffer);
    return {
        name: json.nodes[0]!.name,
        positions: Int16Array.from(floats, v => Math.round(v * positionScale)),
        normals: new Int8Array(elements(attributes.NORMAL!, 3).buffer),
        colors: elements(attributes.COLOR_0!, 3),
        dyes: elements(attributes._DYE!, 3),
        faces: new Uint16Array(elements(indices, 2).buffer),
        projection: elements(attributes._PROJECTION!, 1),
        uvs: new Uint16Array(elements(attributes.TEXCOORD_0!, 4).buffer),
        joints: elements(attributes.JOINTS_0!, 4),
        weights: elements(attributes.WEIGHTS_0!, 4),
    };
}
