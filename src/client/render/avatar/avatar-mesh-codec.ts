import { fairePieces, keeperPieces, orchardPieces, scoutPieces, summerPieces, surveyPieces, type FittedMesh } from "./avatar-study";
import type { Mesh, UV, Vec3 } from "../mesh";
import type { Wardrobe } from "../../../domain/characters";
import { bindings, type RigMesh } from "./avatar-rig";

type BoundLook = Record<typeof bindings[number], string>;

type SummerLook = BoundLook & Record<"skirt" | keyof typeof summerPieces, string>;
type FaireLook = BoundLook & Record<"skirt" | keyof typeof fairePieces, string>;
type SurveyLook = BoundLook & Record<keyof typeof surveyPieces, string>;
type ScoutLook = BoundLook & Record<keyof typeof scoutPieces, string>;
type OrchardLook = BoundLook & Record<keyof typeof orchardPieces, string>;
type KeeperLook = BoundLook & Record<keyof typeof keeperPieces, string>;
type PanelSpec = { binding: RigMesh["binding"]; wear?: (style: Wardrobe) => boolean };

/** Validate each complete kit before decoding any of its motion groups. */
export function decodeLook(data: string | BoundLook | SummerLook | FaireLook | SurveyLook | ScoutLook | OrchardLook | KeeperLook): FittedMesh[] {
    if (typeof data === "string") return [decodeMesh(data)];
    const panels: Record<string, PanelSpec> = "tresses" in data ? fairePieces : "vest" in data ? surveyPieces :
        "tunic" in data ? scoutPieces : "jacket" in data ? orchardPieces : "overalls" in data ? keeperPieces :
        "skirt" in data ? summerPieces : {};
    const pieces = [...bindings, ...("skirt" in data ? ["skirt"] : []), ...Object.keys(panels)];
    const entries: Record<string, string> = data;
    if (Object.keys(data).length !== pieces.length || pieces.some(key => !Object.hasOwn(entries, key) || !entries[key])) {
        throw new Error("Unexpected avatar motion groups");
    }
    const parts: FittedMesh[] = bindings.map(binding => ({ ...decodeMesh(data[binding]), binding }));
    if ("skirt" in data) parts.push({ ...decodeMesh(data.skirt), binding: "skirt" });
    for (const [key, spec] of Object.entries(panels)) {
        parts.push({ ...decodeMesh(entries[key]!), panel: key as FittedMesh["panel"], ...spec });
    }
    return parts;
}

/** Decode one mesh from `scripts/export-avatar-mesh.py`: positions, normals, paint, dye masks, faces, optional projection weights and UVs. */
function decodeMesh(data: string): Mesh {
    const bytes = Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0));
    const view = new DataView(bytes.buffer);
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
