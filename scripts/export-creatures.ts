import { mkdir } from "node:fs/promises";
import { creatures, faceNormal } from "../creature-models";

const out = new URL("../art/creatures/", import.meta.url);
await mkdir(out, { recursive: true });

for (const [name, model] of Object.entries(creatures)) {
    const buffers: Buffer[] = [];
    const views: { buffer: number; byteOffset: number; byteLength: number; target: number }[] = [];
    const accessors: {
        bufferView: number; componentType: number; count: number; type: string;
        min?: number[]; max?: number[];
    }[] = [];
    let offset = 0;
    const add = (data: number[], bounds = false) => {
        const floats = new Float32Array(data);
        const bytes = Buffer.from(floats.buffer);
        const index = views.length;
        views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target: 34962 });
        offset += bytes.length;
        buffers.push(bytes);
        const axes = [0, 1, 2].map((axis) => data.filter((_, i) => i % 3 === axis));
        accessors.push({
            bufferView: index, componentType: 5126, count: data.length / 3, type: "VEC3",
            ...(bounds ? { min: axes.map((v) => Math.min(...v)), max: axes.map((v) => Math.max(...v)) } : {}),
        });
        return index;
    };
    const primitives = model.map(({ vertices, faces }, material) => {
        const positions: number[] = [];
        const normals: number[] = [];
        for (const [i, j, k] of faces) {
            const a = vertices[i]!, b = vertices[j]!, c = vertices[k]!;
            const normal = faceNormal(a, b, c);
            positions.push(...a, ...b, ...c);
            normals.push(...normal, ...normal, ...normal);
        }
        return { attributes: { POSITION: add(positions, true), NORMAL: add(normals) }, material };
    });
    const materials = model.map(({ color }) => ({
        pbrMetallicRoughness: {
            baseColorFactor: [...[1, 3, 5].map((index) => {
                const srgb = parseInt(color.slice(index, index + 2), 16) / 255;
                return srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4;
            }), 1],
            metallicFactor: 0,
            roughnessFactor: .87,
        },
    }));
    const scene = {
        asset: { version: "2.0", generator: "Fablefurrow creature models" },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ name, mesh: 0 }],
        meshes: [{ name, primitives }],
        materials, bufferViews: views, accessors, buffers: [{ byteLength: offset }],
    };
    const json = Buffer.from(JSON.stringify(scene));
    const padding = Buffer.alloc((4 - json.length % 4) % 4, 0x20);
    const head = Buffer.alloc(20);
    head.writeUInt32LE(0x46546c67, 0);
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(head.length + json.length + padding.length + 8 + offset, 8);
    head.writeUInt32LE(json.length + padding.length, 12);
    head.writeUInt32LE(0x4e4f534a, 16);
    const bin = Buffer.alloc(8);
    bin.writeUInt32LE(offset, 0);
    bin.writeUInt32LE(0x004e4942, 4);
    await Bun.write(new URL(`${name}.glb`, out), Buffer.concat([head, json, padding, bin, ...buffers]));
}
