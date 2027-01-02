/** Encode a garment glb into its compressed file. Build-time only; the game reads it with `readGarmentFile`. */
import { MeshoptEncoder } from "meshoptimizer/encoder";
import { concatBytes } from "../../src/client/render/avatar/avatar-glb";
import { garmentHeader, garmentMagic, garmentVersion, garmentViews, vertexStride } from "../../src/client/render/avatar/avatar-garment-file";

// Pin the codec settings, as scripts/avatar-mesh-encoder.ts does.
const vertexLevel = 2;
const vertexVersion = 1;

export async function writeGarmentFile(glb: Uint8Array): Promise<Uint8Array> {
    await MeshoptEncoder.ready;
    const jsonLength = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
    const text = glb.subarray(20, 20 + jsonLength), bin = glb.subarray(20 + jsonLength + 8);
    const header = new DataView(new ArrayBuffer(garmentHeader));
    for (let i = 0; i < garmentMagic.length; i++) header.setUint8(i, garmentMagic.charCodeAt(i));
    header.setUint32(4, garmentVersion, true);
    header.setUint32(8, jsonLength, true);
    const chunks = [new Uint8Array(header.buffer), text];
    const views = garmentViews(JSON.parse(new TextDecoder().decode(text)));
    for (const { at, length, count, stride, index, from } of views) {
        const bytes = bin.slice(at, at + length);
        if (from !== undefined) {
            const base = bin.subarray(views[from]!.at);
            for (let i = 0; i < length; i++) bytes[i]! -= base[i]!;
        }
        const encoded = index ? MeshoptEncoder.encodeIndexSequence(bytes, count, stride)
            : MeshoptEncoder.encodeVertexBufferLevel(bytes, length / vertexStride(stride), vertexStride(stride), vertexLevel, vertexVersion);
        const size = new DataView(new ArrayBuffer(4));
        size.setUint32(0, encoded.length, true);
        chunks.push(new Uint8Array(size.buffer), encoded);
    }
    return Bun.gzipSync(new Uint8Array(concatBytes(chunks)), { level: 9 });
}
