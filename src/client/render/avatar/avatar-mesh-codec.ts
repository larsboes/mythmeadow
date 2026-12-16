import { deltaPrefix, restoreMesh } from "../../../mesh-delta";
import { piecesFor, type MeshModule } from "./avatar-cast";
import { decodeMeshFile } from "./avatar-mesh-file";
import type { FittedMesh } from "./avatar-study";
import type { Mesh, UV, Vec3 } from "../mesh";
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
    const vertices: Vec3[] = [];
    const normals: Vec3[] = [];
    const vertexColors: Vec3[] = [];
    const paintMasks: Vec3[] = [];
    const faces: Mesh["faces"] = [];
    let offset = 8;
    for (let i = 0; i < count; i++) {
        vertices.push([view.getInt16(offset, true) / 8192, view.getInt16(offset + 2, true) / 8192,
            view.getInt16(offset + 4, true) / 8192]);
        offset += 6;
    }
    for (let i = 0; i < count; i++) {
        const x = view.getInt8(offset), y = view.getInt8(offset + 1), z = view.getInt8(offset + 2);
        const length = Math.hypot(x, y, z);
        normals.push([x / length, y / length, z / length]);
        offset += 3;
    }
    const readRgb = (target: Vec3[]) => {
        for (let i = 0; i < count; i++) {
            target.push([bytes[offset]! / 255, bytes[offset + 1]! / 255, bytes[offset + 2]! / 255]);
            offset += 3;
        }
    };
    readRgb(vertexColors);
    readRgb(paintMasks);
    for (let i = 0; i < triangles; i++) {
        faces.push([view.getUint16(offset, true), view.getUint16(offset + 2, true), view.getUint16(offset + 4, true)]);
        offset += 6;
    }
    // Authored paint can replace atlas sampling on individual vertices. Older meshes omit the optional weight stream.
    const textureWeights = offset === bytes.length ? undefined :
        Array.from(bytes.subarray(offset, offset + count), (weight) => weight / 255);
    if (textureWeights) offset += count;
    let detailUVs: UV[] | undefined;
    if (offset !== bytes.length) {
        if (bytes.length !== offset + 4 + 4 * count || String.fromCharCode(...bytes.subarray(offset, offset + 4)) !== "UV01") {
            throw new Error("Invalid avatar texture stream");
        }
        offset += 4;
        detailUVs = Array.from({ length: count }, (_, i) =>
            [view.getUint16(offset + 4 * i, true) / 65535, view.getUint16(offset + 4 * i + 2, true) / 65535]);
    }
    return { vertices, normals, vertexColors, paintMasks, faces, textureWeights, detailUVs, color: "#ffffff" };
}
