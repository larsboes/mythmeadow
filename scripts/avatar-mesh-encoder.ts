/** Encode a fitted look's packed pieces into its `.mesh` file. Build-time only; the game ships just the decoder. */
import { MeshoptEncoder } from "meshoptimizer/encoder";
import {
    interleaveVertices, meshVertexStride, packedLayout, packedTriangles, writeMeshFile,
} from "../src/client/render/avatar/avatar-mesh-file";

// Pin the codec settings: a different level or version changes the file bytes, not the decoded mesh.
const vertexLevel = 2;
const vertexVersion = 1;

/** Keep the exporter's vertex and triangle order, so `hairTrim` ranges and draw order stay valid. */
export async function encodeMeshFile(pieces: readonly Uint8Array[]) {
    await MeshoptEncoder.ready;
    return writeMeshFile(pieces.map(packed => {
        const layout = packedLayout(packed);
        const vertexStream = MeshoptEncoder.encodeVertexBufferLevel(
            interleaveVertices(packed, layout), layout.vertices, meshVertexStride, vertexLevel, vertexVersion);
        const indexStream = MeshoptEncoder.encodeIndexSequence(packedTriangles(packed, layout).slice(), 3 * layout.triangles, 2);
        return { ...layout, vertexStream, indexStream };
    }));
}

/** Split the exporter's intermediate `<look>.packed` file: each piece as a u32 byte length, then its packed bytes. */
export function readPackedPieces(file: Uint8Array) {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const pieces: Uint8Array[] = [];
    for (let offset = 0; offset < file.length;) {
        const length = view.getUint32(offset, true);
        pieces.push(file.subarray(offset + 4, offset += 4 + length));
        if (offset > file.length) throw new Error("Truncated packed export");
    }
    return pieces;
}
