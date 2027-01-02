import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { meshModule } from "../../../scripts/avatar-parts/committed";
import { encodeMeshFile } from "../../../scripts/avatar-mesh-encoder";
import { decodeMeshFile, meshFileMagic, readMeshFile } from "../../client/render/avatar/avatar-mesh-file";
import { decodeMesh, readPieces } from "../../client/render/avatar/avatar-mesh-codec";
import { tris } from "./mesh-tuples";

const meshes = resolve(import.meta.dirname, "../../../art/characters/meshes");

/** A packed piece as `pack()` in scripts/export-avatar-mesh.py writes it, with every optional stream. */
function packedPiece(vertices: number, triangles: [number, number, number][]) {
    const bytes = new Uint8Array(8 + 15 * vertices + 6 * triangles.length + vertices + 4 + 4 * vertices);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, vertices, true);
    view.setUint32(4, triangles.length, true);
    for (let i = 8; i < 8 + 15 * vertices; i++) bytes[i] = (i * 37 + 11) & 255;
    const faces = 8 + 15 * vertices;
    triangles.flat().forEach((index, i) => view.setUint16(faces + 2 * i, index, true));
    const weights = faces + 6 * triangles.length;
    for (let i = 0; i < vertices; i++) bytes[weights + i] = (i * 13) & 255;
    bytes.set(new TextEncoder().encode("UV01"), weights + vertices);
    for (let i = weights + vertices + 4; i < bytes.length; i++) bytes[i] = (i * 7) & 255;
    return bytes;
}

test("a fitted mesh file restores the exact packed bytes in their original order", async () => {
    const pieces = [packedPiece(4, [[0, 1, 2], [2, 1, 3], [3, 0, 2]]), packedPiece(3, [[2, 0, 1]])];
    const file = await encodeMeshFile(pieces);
    expect(new TextDecoder().decode(file.subarray(0, 4))).toBe(meshFileMagic);
    const decoded = await decodeMeshFile(file);
    expect(decoded).toEqual(pieces);
    expect(tris(decodeMesh(decoded[0]!).faces)).toEqual([[0, 1, 2], [2, 1, 3], [3, 0, 2]]);
    expect(await encodeMeshFile(decoded)).toEqual(file);
});

test("the mesh file rejects other formats, versions, truncation and pieces without UVs", async () => {
    const file = await encodeMeshFile([packedPiece(3, [[0, 1, 2]])]);
    expect(() => readMeshFile(new TextEncoder().encode("export default"))).toThrow("Not a fitted mesh file");
    const future = file.slice();
    new DataView(future.buffer).setUint32(4, 2, true);
    expect(() => readMeshFile(future)).toThrow("Unsupported fitted mesh file version");
    expect(() => readMeshFile(file.subarray(0, -1))).toThrow("Truncated or padded fitted mesh file");
    const legacy = packedPiece(3, [[0, 1, 2]]).subarray(0, 8 + 15 * 3 + 6);
    await expect(encodeMeshFile([legacy])).rejects.toThrow("needs projection weights and UVs");
});

const files = readdirSync(meshes).filter(file => file.endsWith(".mesh"));
test("the cast has committed mesh files", () => expect(files.length).toBeGreaterThan(250));

test.each([...Map.groupBy(files, file => file.split("-")[0]!)])("every committed mesh file of %s matches its module and re-encodes to the same bytes", async (_, worn) => {
    for (const file of worn) {
        const look = file.slice(0, -".mesh".length);
        const module = await meshModule(look), pieces = await readPieces(module);
        expect(Object.keys(pieces), look).toEqual([...module.pieces]);
        expect(Buffer.from(await encodeMeshFile(Object.values(pieces))).equals(await Bun.file(`${meshes}/${file}`).bytes()), look).toBeTrue();
    }
});
