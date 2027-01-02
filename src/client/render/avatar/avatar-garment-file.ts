/**
 * The compressed file of one part (#1): a garment in `art/characters/parts/garments/<pattern>/<slug>.garment`, or a
 * shape of an own part in `art/characters/parts/own/<character>/<slug>.part`.
 *
 * It restores the exact bytes of a glb that `writeGlb` wrote. Each buffer view goes through the meshoptimizer codec of
 * the `.mesh` files. A wearer's normals and paint are stored as their difference from the neutral ones, which is mostly
 * zero. Gzip then packs the whole file: about a tenth of the glb for seven wearers.
 *
 * Layout before gzip, little-endian: `MGAR`, u32 version, u32 length of the glb's JSON, the JSON, then per buffer view
 * u32 length and the encoded bytes. The encoder lives in scripts/avatar-parts/garment-encoder.ts and never ships.
 */
import { concatBytes } from "./avatar-glb";
import { meshopt } from "./avatar-mesh-file";

export const garmentMagic = "MGAR";
export const garmentVersion = 1;
/** Byte length before the JSON. */
export const garmentHeader = 12;

type Json = {
    accessors: { bufferView: number; count: number }[];
    bufferViews: { byteOffset: number; byteLength: number }[];
    meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
};
/** How a buffer view is stored: its codec, element count and size, and the view it is the difference from. */
type View = { at: number; length: number; count: number; stride: number; index: boolean; from?: number };

/** The buffer views of a glb's JSON in file order. */
export function garmentViews(json: Json): View[] {
    const { attributes, indices } = json.meshes[0]!.primitives[0]!;
    const viewOf = (accessor: number) => json.accessors[accessor]!.bufferView;
    const views = json.bufferViews.map(({ byteOffset: at, byteLength: length }, i): View => {
        const { count } = json.accessors.find(a => a.bufferView === i)!;
        return { at, length, count, stride: length / count, index: false };
    });
    views[viewOf(indices)]!.index = true;
    for (const [name, accessor] of Object.entries(attributes)) {
        const base = /^_[A-Z]+_NORMAL$/.test(name) ? "NORMAL" : /^_[A-Z]+_COLOR$/.test(name) ? "COLOR_0" : undefined;
        if (base) views[viewOf(accessor)]!.from = viewOf(attributes[base]!);
    }
    return views;
}

const padded = (length: number) => length + (4 - length % 4) % 4;

export async function gunzip(file: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
    const stream = new Blob([new Uint8Array(file)]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Decode a part file to its glb. */
export async function readGarmentFile(file: Uint8Array): Promise<Uint8Array> {
    const codec = await meshopt();
    const data = await gunzip(file);
    const view = new DataView(data.buffer);
    if (String.fromCharCode(...data.subarray(0, 4)) !== garmentMagic || view.getUint32(4, true) !== garmentVersion) {
        throw new Error("Not a garment file of this version");
    }
    const jsonLength = view.getUint32(8, true);
    const text = data.subarray(garmentHeader, garmentHeader + jsonLength);
    const views = garmentViews(JSON.parse(new TextDecoder().decode(text)) as Json);
    const bin = new Uint8Array(views.reduce((end, v) => Math.max(end, padded(v.at + v.length)), 0));
    let offset = garmentHeader + jsonLength;
    for (const { at, length, count, stride, index, from } of views) {
        const size = view.getUint32(offset, true);
        const encoded = data.subarray(offset + 4, offset += 4 + size);
        const out = new Uint8Array(length);
        if (index) codec.decodeIndexSequence(out, count, stride, encoded);
        else codec.decodeVertexBuffer(out, length / vertexStride(stride), vertexStride(stride), encoded);
        if (from !== undefined) {
            const base = bin.subarray(views[from]!.at);
            for (let i = 0; i < length; i++) out[i]! += base[i]!;
        }
        bin.set(out, at);
    }
    if (offset !== data.length) throw new Error("Truncated or padded garment file");
    const header = new DataView(new ArrayBuffer(20)), binHeader = new DataView(new ArrayBuffer(8));
    [0x46546c67, 2, 20 + jsonLength + 8 + bin.length, jsonLength, 0x4e4f534a].forEach((word, i) => header.setUint32(4 * i, word, true));
    binHeader.setUint32(0, bin.length, true);
    binHeader.setUint32(4, 0x004e4942, true);
    return concatBytes([new Uint8Array(header.buffer), text, new Uint8Array(binHeader.buffer), bin]);
}

/** The vertex codec takes strides in steps of four bytes up to 256. A matrix view fits as it is. */
export const vertexStride = (stride: number) => {
    if (stride % 4 || stride > 256) throw new Error(`A garment view has an element of ${stride} bytes`);
    return stride;
};
