/**
 * The binary file of packed mesh pieces. The shared shoes use it, `art/characters/meshes/mira-shoes.mesh`.
 *
 * Each piece keeps the exporter's vertex and triangle order. Vertices use the meshoptimizer vertex
 * codec, triangles the index sequence codec. Decoding restores the exact bytes of `pack()` in
 * scripts/export-avatar-mesh.py, which {@link decodeMesh} reads. The `.ts` module beside the file
 * names the pieces in file order.
 *
 * Layout, little-endian:
 * - `MMSH`, u32 format version, u32 piece count
 * - per piece: u32 vertices, u32 triangles, u32 vertex stream bytes, u32 index stream bytes
 * - per piece: the vertex stream, then the index stream
 */
export const meshFileMagic = "MMSH";
const meshFileVersion = 1;
const fileHeader = 12;
const pieceHeader = 16;

/** One interleaved vertex: position i16×3, normal i8×3, projection weight, color RGB, dye mask RGB, UV u16×2. */
export const meshVertexStride = 20;
const uvTag = "UV01";

/** Vertex and triangle counts of one packed piece, which must carry projection weights and UVs. */
type PackedLayout = { vertices: number; triangles: number };

/** Packed stream offsets: see `pack()` in scripts/export-avatar-mesh.py. */
function offsets({ vertices: n, triangles }: PackedLayout) {
    const normals = 8 + 6 * n, colors = normals + 3 * n, masks = colors + 3 * n, faces = masks + 3 * n;
    const weights = faces + 6 * triangles, tag = weights + n, uvs = tag + 4;
    return { normals, colors, masks, faces, weights, tag, uvs, end: uvs + 4 * n };
}

/** Read and validate the layout of one packed piece. A fitted piece always has every optional stream. */
export function packedLayout(packed: Uint8Array): PackedLayout {
    const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
    const layout = { vertices: view.getUint32(0, true), triangles: view.getUint32(4, true) };
    const at = offsets(layout);
    if (packed.length !== at.end || String.fromCharCode(...packed.subarray(at.tag, at.uvs)) !== uvTag) {
        throw new Error("A fitted mesh piece needs projection weights and UVs");
    }
    return layout;
}

/** Where each packed stream lands inside one interleaved vertex: stream start, bytes per vertex, offset in the vertex. */
function lanes(layout: PackedLayout) {
    const at = offsets(layout);
    return [[8, 6, 0], [at.normals, 3, 6], [at.weights, 1, 9], [at.colors, 3, 10], [at.masks, 3, 13], [at.uvs, 4, 16]] as const;
}

/** Interleave the vertex streams of a packed piece for the vertex codec. */
export function interleaveVertices(packed: Uint8Array, layout: PackedLayout) {
    const out = new Uint8Array(layout.vertices * meshVertexStride);
    for (const [start, size, lane] of lanes(layout)) {
        for (let i = 0; i < layout.vertices; i++) {
            for (let b = 0; b < size; b++) out[i * meshVertexStride + lane + b] = packed[start + i * size + b]!;
        }
    }
    return out;
}

/** The packed triangle stream: u16 × 3 per triangle. */
export function packedTriangles(packed: Uint8Array, layout: PackedLayout) {
    const at = offsets(layout);
    return packed.subarray(at.faces, at.weights);
}

/** Undo {@link interleaveVertices} and rebuild the exact packed piece. */
function packPiece(vertices: Uint8Array, triangles: Uint8Array, layout: PackedLayout) {
    const at = offsets(layout);
    const packed = new Uint8Array(at.end);
    const view = new DataView(packed.buffer);
    view.setUint32(0, layout.vertices, true);
    view.setUint32(4, layout.triangles, true);
    for (const [start, size, lane] of lanes(layout)) {
        for (let i = 0; i < layout.vertices; i++) {
            for (let b = 0; b < size; b++) packed[start + i * size + b] = vertices[i * meshVertexStride + lane + b]!;
        }
    }
    packed.set(triangles, at.faces);
    for (let i = 0; i < uvTag.length; i++) packed[at.tag + i] = uvTag.charCodeAt(i);
    return packed;
}

/** One encoded piece as stored in the file. */
type EncodedPiece = PackedLayout & { vertexStream: Uint8Array; indexStream: Uint8Array };

/** Write the file container. The encoder lives in scripts/avatar-mesh-encoder.ts and never ships. */
export function writeMeshFile(pieces: readonly EncodedPiece[]) {
    const streams = pieces.reduce((sum, p) => sum + p.vertexStream.length + p.indexStream.length, 0);
    const file = new Uint8Array(fileHeader + pieceHeader * pieces.length + streams);
    const view = new DataView(file.buffer);
    for (let i = 0; i < meshFileMagic.length; i++) file[i] = meshFileMagic.charCodeAt(i);
    view.setUint32(4, meshFileVersion, true);
    view.setUint32(8, pieces.length, true);
    let offset = fileHeader + pieceHeader * pieces.length;
    pieces.forEach((piece, i) => {
        const at = fileHeader + pieceHeader * i;
        view.setUint32(at, piece.vertices, true);
        view.setUint32(at + 4, piece.triangles, true);
        view.setUint32(at + 8, piece.vertexStream.length, true);
        view.setUint32(at + 12, piece.indexStream.length, true);
        file.set(piece.vertexStream, offset);
        file.set(piece.indexStream, offset += piece.vertexStream.length);
        offset += piece.indexStream.length;
    });
    return file;
}

/** Split the file container into its encoded pieces. */
export function readMeshFile(file: Uint8Array): EncodedPiece[] {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    if (file.length < fileHeader || String.fromCharCode(...file.subarray(0, 4)) !== meshFileMagic) {
        throw new Error("Not a fitted mesh file");
    }
    if (view.getUint32(4, true) !== meshFileVersion) throw new Error("Unsupported fitted mesh file version");
    const count = view.getUint32(8, true);
    let offset = fileHeader + pieceHeader * count;
    const pieces: EncodedPiece[] = [];
    for (let i = 0; i < count; i++) {
        const at = fileHeader + pieceHeader * i;
        const vertexBytes = view.getUint32(at + 8, true), indexBytes = view.getUint32(at + 12, true);
        const vertexStream = file.subarray(offset, offset += vertexBytes);
        const indexStream = file.subarray(offset, offset += indexBytes);
        pieces.push({ vertices: view.getUint32(at, true), triangles: view.getUint32(at + 4, true), vertexStream, indexStream });
    }
    if (offset !== file.length) throw new Error("Truncated or padded fitted mesh file");
    return pieces;
}

/** Fetch a binary avatar file. */
export async function fetchBytes(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Avatar file ${url}: HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
}

type Decoder = typeof import("meshoptimizer/decoder").MeshoptDecoder;
let decoder: Promise<Decoder> | undefined;

/** Load the WebAssembly decoder on first use, so looks that are never worn cost nothing. */
export function meshopt() {
    decoder ??= import("meshoptimizer/decoder").then(async ({ MeshoptDecoder }) => {
        await MeshoptDecoder.ready;
        return MeshoptDecoder;
    });
    return decoder;
}

/** Decode every piece of a `.mesh` file into the packed bytes that the exporter wrote. */
export async function decodeMeshFile(file: Uint8Array): Promise<Uint8Array[]> {
    const codec = await meshopt();
    return readMeshFile(file).map(piece => {
        const vertices = new Uint8Array(piece.vertices * meshVertexStride);
        codec.decodeVertexBuffer(vertices, piece.vertices, meshVertexStride, piece.vertexStream);
        const triangles = new Uint8Array(6 * piece.triangles);
        codec.decodeIndexSequence(triangles, 3 * piece.triangles, 2, piece.indexStream);
        return packPiece(vertices, triangles, piece);
    });
}
