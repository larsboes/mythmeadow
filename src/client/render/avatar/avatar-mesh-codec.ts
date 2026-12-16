import { deltaPrefix, restoreMesh } from "../../../mesh-delta";
import { piecesFor, type MeshModule } from "./avatar-cast";
import { decodeMeshFile } from "./avatar-mesh-file";
import type { FittedMesh } from "./avatar-study";
import type { Mesh } from "../mesh";
import { bindings } from "./avatar-rig";

/**
 * A bound look: one mesh per rig binding, an optional skirt, and the optional pieces of its cast row.
 * Each mesh is the exporter's packed bytes, or base64 text of them.
 */
export type BoundLook = Readonly<Record<string, string | Uint8Array>>;

/** Fetch and decode the binary file of a fitted look into its packed pieces, keyed by the names in its module. */
export async function readLook(module: MeshModule): Promise<Record<string, Uint8Array>> {
    if ("default" in module) throw new Error("Expected a fitted look, not a single illustrated mesh");
    const response = await fetch(module.meshUrl);
    if (!response.ok) throw new Error(`Avatar mesh ${module.meshUrl}: HTTP ${response.status}`);
    const packed = await decodeMeshFile(new Uint8Array(await response.arrayBuffer()));
    if (packed.length !== module.pieces.length) throw new Error("Avatar mesh pieces do not match their module");
    return Object.fromEntries(module.pieces.map((name, i) => [name, packed[i]!]));
}

/** Decode any look module: a fitted look's binary file, or an illustrated base64 mesh. The body carries `hairTrim`. */
export async function loadLook(module: MeshModule): Promise<FittedMesh[]> {
    if ("default" in module) return decodeLook(module.default);
    const parts = decodeLook(await readLook(module));
    if (module.hairTrim) parts[0]!.hairTrim = module.hairTrim;
    return parts;
}

/** Validate each complete kit before decoding any of its motion groups. */
export function decodeLook(data: string | BoundLook): FittedMesh[] {
    if (typeof data === "string") return [decodeMesh(data)];
    const extra = Object.keys(data).filter(key => key !== "skirt" && !(bindings as readonly string[]).includes(key));
    const panels = piecesFor(extra) ?? {};
    const pieces = [...bindings, ...("skirt" in data ? ["skirt"] : []), ...Object.keys(panels)];
    const entries = data;
    if (Object.keys(data).length !== pieces.length || pieces.some(key => !Object.hasOwn(entries, key) || !entries[key]?.length)) {
        throw new Error("Unexpected avatar motion groups");
    }
    const parts: FittedMesh[] = bindings.map(binding => ({ ...decodeMesh(entries[binding]!), binding }));
    if (entries.skirt) parts.push({ ...decodeMesh(entries.skirt), binding: "skirt" });
    for (const [key, spec] of Object.entries(panels)) {
        parts.push({ ...decodeMesh(entries[key]!), panel: key as FittedMesh["panel"], ...spec });
    }
    return parts;
}

/** Packed bytes, or base64 text from an illustrated module, optionally delta-filtered by the browser build. */
function meshBytes(data: string | Uint8Array) {
    if (typeof data !== "string") return data;
    const filtered = data.startsWith(deltaPrefix);
    const bytes = Uint8Array.from(atob(filtered ? data.slice(deltaPrefix.length) : data), byte => byte.charCodeAt(0));
    if (filtered) restoreMesh(bytes);
    return bytes;
}

/** Decode one mesh from `scripts/export-avatar-mesh.py`: positions, normals, paint, dye masks, faces, optional projection weights and UVs. */
export function decodeMesh(data: string | Uint8Array): Mesh {
    const bytes = meshBytes(data);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(0, true);
    const triangles = view.getUint32(4, true);
    // 16-bit fixed point fits a float32 exactly, and the packed indices are 16-bit.
    const vertices = new Float32Array(3 * count);
    const normals = new Float64Array(3 * count);
    const faces = new Uint16Array(3 * triangles);
    let offset = 8;
    for (let i = 0; i < 3 * count; i++, offset += 2) vertices[i] = view.getInt16(offset, true) / 8192;
    for (let i = 0; i < 3 * count; i += 3, offset += 3) {
        const x = view.getInt8(offset), y = view.getInt8(offset + 1), z = view.getInt8(offset + 2);
        const length = Math.hypot(x, y, z);
        normals[i] = x / length;
        normals[i + 1] = y / length;
        normals[i + 2] = z / length;
    }
    const readRgb = () => {
        const target = new Float64Array(3 * count);
        for (let i = 0; i < 3 * count; i++) target[i] = bytes[offset++]! / 255;
        return target;
    };
    const vertexColors = readRgb();
    const paintMasks = readRgb();
    for (let i = 0; i < 3 * triangles; i++, offset += 2) faces[i] = view.getUint16(offset, true);
    // Authored paint can replace atlas sampling on individual vertices. Older meshes omit the optional weight stream.
    let textureWeights: Float64Array | undefined;
    if (offset !== bytes.length) {
        textureWeights = new Float64Array(count);
        for (let i = 0; i < count; i++) textureWeights[i] = bytes[offset++]! / 255;
    }
    let detailUVs: Float64Array | undefined;
    if (offset !== bytes.length) {
        if (bytes.length !== offset + 4 + 4 * count || String.fromCharCode(...bytes.subarray(offset, offset + 4)) !== "UV01") {
            throw new Error("Invalid avatar texture stream");
        }
        offset += 4;
        detailUVs = new Float64Array(2 * count);
        for (let i = 0; i < 2 * count; i++, offset += 2) detailUVs[i] = view.getUint16(offset, true) / 65535;
    }
    return { vertices, normals, vertexColors, paintMasks, faces, textureWeights, detailUVs, color: "#ffffff" };
}
