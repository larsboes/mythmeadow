/**
 * Binary glTF for skinned avatar parts and assembled outfits (#1).
 *
 * `writeGlb` writes one skinned primitive over the shared skeleton. Joints sit at their rest heads and
 * the inverse binds undo that offset, so the file's positions are rest-pose model units; a root scale
 * maps them to world units. Attributes narrower than four bytes use a four-byte stride, as glTF requires.
 * `readPartGlb` reads a part written by scripts/avatar-parts/build-looks.ts back to its packed streams.
 */
import type { Joint } from "./avatar-skeleton";

/** One packed part: the streams of `pack([layer])` in scripts/export-avatar-mesh.py. */
export type PackedPart = {
    positions: Int16Array; normals: Int8Array; colors: Uint8Array; dyes: Uint8Array;
    faces: Uint16Array; projection: Uint8Array; uvs: Uint16Array;
};
/** A packed part with four joints and normalized weights per vertex, as stored in its file. */
type SkinnedPackedPart = PackedPart & { name: string; joints: Uint8Array; weights: Uint8Array };

export const positionScale = 8192;
const uvTag = "UV01";
const FLOAT = 5126, BYTE = 5120, UBYTE = 5121, USHORT = 5123, UINT = 5125;
const ARRAY = 34962, ELEMENTS = 34963;

/** Join byte chunks without Node's Buffer, which may share a pooled ArrayBuffer. */
export function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
    const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
    let at = 0;
    for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
    return out;
}

const bytesOf = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** Split the bytes of `pack([layer])` into its streams. */
export function readPacked(bytes: Uint8Array): PackedPart {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = view.getUint32(0, true), t = view.getUint32(4, true);
    let at = 8;
    // Copy each stream so that typed views of any width start aligned.
    const take = (length: number) => {
        const copy = new Uint8Array(bytes.subarray(at, at + length)).buffer;
        at += length;
        return copy;
    };
    const part: PackedPart = {
        positions: new Int16Array(take(6 * n)), normals: new Int8Array(take(3 * n)),
        colors: new Uint8Array(take(3 * n)), dyes: new Uint8Array(take(3 * n)),
        faces: new Uint16Array(take(6 * t)), projection: new Uint8Array(take(n)), uvs: new Uint16Array(0),
    };
    if (String.fromCharCode(...bytes.subarray(at, at + 4)) !== uvTag) throw new Error("A fitted part needs UVs");
    at += 4;
    part.uvs = new Uint16Array(take(4 * n));
    if (at !== bytes.length) throw new Error("Trailing bytes after a packed part");
    return part;
}

/** Join packed parts in order into one packed piece, as `pack(layers)` does. */
export function packParts(parts: readonly PackedPart[]): Uint8Array {
    const n = parts.reduce((sum, p) => sum + p.projection.length, 0);
    const t = parts.reduce((sum, p) => sum + p.faces.length / 3, 0);
    const header = new DataView(new ArrayBuffer(8));
    header.setUint32(0, n, true);
    header.setUint32(4, t, true);
    const chunks: Uint8Array[] = [new Uint8Array(header.buffer)];
    for (const key of ["positions", "normals", "colors", "dyes"] as const) for (const p of parts) chunks.push(bytesOf(p[key]));
    // Plain loops here and below: a callback per element took a third of a look's load time.
    const faces = new Uint16Array(3 * t);
    let cursor = 0, at = 0;
    for (const p of parts) {
        for (let i = 0; i < p.faces.length; i++) faces[at++] = p.faces[i]! + cursor;
        cursor += p.projection.length;
    }
    chunks.push(bytesOf(faces));
    for (const p of parts) chunks.push(p.projection);
    chunks.push(new TextEncoder().encode(uvTag));
    for (const p of parts) chunks.push(bytesOf(p.uvs));
    return concatBytes(chunks);
}

/** One vertex attribute: its typed data, glTF type and component count, and whether it is normalized. */
type Attribute = { data: Int8Array | Uint8Array | Int16Array | Uint16Array | Float32Array; type: "SCALAR" | "VEC2" | "VEC3" | "VEC4"; normalized?: boolean };
const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as const;

function componentType(data: Attribute["data"]) {
    if (data instanceof Float32Array) return FLOAT;
    if (data instanceof Int8Array) return BYTE;
    if (data instanceof Uint8Array) return UBYTE;
    return data instanceof Uint16Array ? USHORT : 5122;
}

/** A skinned primitive: POSITION in model units, other attributes by glTF name, triangle indices. */
type GlbMesh = {
    name: string; attributes: Record<string, Attribute>; indices: Uint16Array | Uint32Array;
    /** Root joint scale: model units to world units. */
    scale?: number;
    material?: { roughness: number; metallic: number };
    extras?: Record<string, unknown>;
};

/** Write one skinned primitive over the skeleton as binary glTF. */
export function writeGlb(mesh: GlbMesh, skeleton: readonly Joint[]): Uint8Array {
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
    const accessor = (bufferView: number, type: number, count: number, kind: string, more: object = {}) => {
        accessors.push({ bufferView, componentType: type, count, type: kind, ...more });
        return accessors.length - 1;
    };
    const position = mesh.attributes.POSITION!.data as Float32Array;
    const count = position.length / 3;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < position.length; i++) {
        min[i % 3] = Math.min(min[i % 3]!, position[i]!);
        max[i % 3] = Math.max(max[i % 3]!, position[i]!);
    }
    const attributes: Record<string, number> = {};
    for (const [name, { data, type, normalized }] of Object.entries(mesh.attributes)) {
        const width = components[type] * data.BYTES_PER_ELEMENT;
        let bytes = bytesOf(data), stride: number | undefined;
        if (width % 4) {
            // Spread each element to a four-byte stride.
            stride = width + (4 - width % 4);
            const spread = new Uint8Array(count * stride);
            for (let i = 0; i < count; i++) spread.set(bytes.subarray(i * width, i * width + width), i * stride);
            bytes = spread;
        }
        attributes[name] = accessor(view(bytes, stride, ARRAY), componentType(data), count, type,
            { ...(normalized ? { normalized } : {}), ...(name === "POSITION" ? { min, max } : {}) });
    }
    const indices = accessor(view(bytesOf(mesh.indices), undefined, ELEMENTS),
        mesh.indices instanceof Uint32Array ? UINT : USHORT, mesh.indices.length, "SCALAR");
    // Column-major translation by the negated rest head.
    const binds = new Float32Array(16 * skeleton.length);
    skeleton.forEach(({ head }, j) => binds.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -head[0], -head[1], -head[2], 1], 16 * j));
    const inverseBindMatrices = accessor(view(bytesOf(binds)), FLOAT, skeleton.length, "MAT4");
    const root = skeleton.findIndex(j => !j.parent) + 1;
    const nodes = [
        { name: mesh.name, mesh: 0, skin: 0 },
        ...skeleton.map(({ name, parent, head }) => {
            const base = parent ? skeleton.find(j => j.name === parent)!.head : [0, 0, 0];
            const children = skeleton.flatMap((j, i) => j.parent === name ? [i + 1] : []);
            return { name, translation: head.map((v, i) => v - base[i]!),
                ...(!parent && mesh.scale ? { scale: [mesh.scale, mesh.scale, mesh.scale] } : {}),
                ...(children.length ? { children } : {}) };
        }),
    ];
    // Integer normals need KHR_mesh_quantization. Colors, coordinates, joints and weights are core types.
    const quantized = !(mesh.attributes.NORMAL?.data instanceof Float32Array);
    const { roughness = 1, metallic = 0 } = mesh.material ?? {};
    const json = {
        asset: { version: "2.0", generator: "Mythmeadow avatar-glb.ts" },
        ...(quantized ? { extensionsUsed: ["KHR_mesh_quantization"], extensionsRequired: ["KHR_mesh_quantization"] } : {}),
        scene: 0, scenes: [{ nodes: [0, root] }], nodes,
        meshes: [{ name: mesh.name, primitives: [{ attributes, indices, material: 0 }] }],
        materials: [{ name: "vertex paint", pbrMetallicRoughness: { metallicFactor: metallic, roughnessFactor: roughness } }],
        skins: [{ joints: skeleton.map((_, j) => j + 1), inverseBindMatrices, skeleton: root }],
        accessors, bufferViews: views, buffers: [{ byteLength: length }], ...(mesh.extras ? { extras: mesh.extras } : {}),
    };
    const text = new TextEncoder().encode(JSON.stringify(json));
    const jsonChunk = concatBytes([text, new Uint8Array((4 - text.length % 4) % 4).fill(0x20)]);
    const bin = concatBytes(chunks);
    const header = new DataView(new ArrayBuffer(20));
    header.setUint32(0, 0x46546c67, true); header.setUint32(4, 2, true);
    header.setUint32(8, 20 + jsonChunk.length + 8 + bin.length, true);
    header.setUint32(12, jsonChunk.length, true); header.setUint32(16, 0x4e4f534a, true);
    const binHeader = new DataView(new ArrayBuffer(8));
    binHeader.setUint32(0, bin.length, true); binHeader.setUint32(4, 0x004e4942, true);
    return concatBytes([new Uint8Array(header.buffer), jsonChunk, new Uint8Array(binHeader.buffer), bin]);
}

/** The attributes of one exported part, keeping every packed value so it reads back exactly. */
export function partAttributes(part: SkinnedPackedPart): Record<string, Attribute> {
    return {
        POSITION: { data: Float32Array.from(part.positions, v => v / positionScale), type: "VEC3" },
        NORMAL: { data: part.normals, type: "VEC3", normalized: true },
        TEXCOORD_0: { data: part.uvs, type: "VEC2", normalized: true },
        COLOR_0: { data: part.colors, type: "VEC3", normalized: true },
        JOINTS_0: { data: part.joints, type: "VEC4" },
        WEIGHTS_0: { data: part.weights, type: "VEC4", normalized: true },
        _DYE: { data: part.dyes, type: "VEC3", normalized: true },
        _PROJECTION: { data: part.projection, type: "SCALAR", normalized: true },
    };
}

type Json = {
    nodes: { name: string }[];
    accessors: { bufferView: number; count: number; componentType: number; type: keyof typeof components }[];
    bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[];
    meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
    extras?: Record<string, unknown>;
};

const componentBytes: Record<number, number> = { [FLOAT]: 4, [BYTE]: 1, [UBYTE]: 1, [USHORT]: 2, 5122: 2, [UINT]: 4 };

/**
 * Read a glb written by {@link writeGlb}. `stream` unpacks one attribute to its tightly packed element bytes. A garment
 * holds the finishes of every wearer, so a reader asks only for the streams it needs.
 */
export function readGlb(file: Uint8Array) {
    const dv = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const jsonLength = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + jsonLength))) as Json;
    const bin = file.subarray(20 + jsonLength + 8);
    const elements = (index: number) => {
        const { bufferView, count, componentType, type } = json.accessors[index]!;
        const width = componentBytes[componentType]! * components[type];
        const { byteOffset, byteLength, byteStride } = json.bufferViews[bufferView]!;
        const source = bin.subarray(byteOffset, byteOffset + byteLength);
        // Copy into a fresh buffer, so typed views of any width start aligned.
        if (!byteStride || byteStride === width) return new Uint8Array(source);
        const out = new Uint8Array(count * width);
        for (let from = 0, to = 0; to < out.length; from += byteStride) {
            for (let b = 0; b < width; b++) out[to++] = source[from + b]!;
        }
        return out;
    };
    const { attributes, indices } = json.meshes[0]!.primitives[0]!;
    return {
        name: json.nodes[0]!.name, extras: json.extras ?? {}, names: Object.keys(attributes), has: (name: string) => name in attributes,
        stream: (name: string) => {
            if (!(name in attributes)) throw new Error(`The glb has no ${name}`);
            return elements(attributes[name]!);
        },
        indices: new Uint16Array(elements(indices).buffer),
    };
}

/**
 * Read a part written with {@link partAttributes} back to its packed streams, joints and weights. `formula` marks a
 * part that keeps the formula rig: its weights are root weights only.
 */
export function readPartGlb(file: Uint8Array): SkinnedPackedPart & { formula: boolean } {
    const { name, stream, indices, extras } = readGlb(file);
    const points = new Float32Array(stream("POSITION").buffer), positions = new Int16Array(points.length);
    for (let i = 0; i < points.length; i++) positions[i] = Math.round(points[i]! * positionScale);
    return {
        name,
        positions,
        normals: new Int8Array(stream("NORMAL").buffer),
        colors: stream("COLOR_0"),
        dyes: stream("_DYE"),
        faces: indices,
        projection: stream("_PROJECTION"),
        uvs: new Uint16Array(stream("TEXCOORD_0").buffer),
        joints: stream("JOINTS_0"),
        weights: stream("WEIGHTS_0"),
        formula: extras.formula === true,
    };
}
