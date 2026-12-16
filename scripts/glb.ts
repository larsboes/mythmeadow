import { faceNormal, vec3At, type Mesh } from "../src/client/render/mesh";

export function makeGlb(name: string, model: Mesh[], generator: string) {
    const buffers: Buffer[] = [];
    const views: { buffer: number; byteOffset: number; byteLength: number; target: number }[] = [];
    const accessors: {
        bufferView: number; componentType: number; count: number; type: string;
        min?: number[]; max?: number[];
    }[] = [];
    let offset = 0;
    const addView = (bytes: Buffer, target: number) => {
        const index = views.length;
        views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
        buffers.push(bytes);
        const padding = (4 - bytes.length % 4) % 4;
        if (padding) buffers.push(Buffer.alloc(padding));
        offset += bytes.length + padding;
        return index;
    };
    const add = (data: number[], bounds = false) => {
        const floats = new Float32Array(data);
        const bufferView = addView(Buffer.from(floats.buffer), 34962);
        const index = accessors.length;
        const axes = bounds ? [0, 1, 2].map((axis) => data.filter((_, i) => i % 3 === axis)) : [];
        accessors.push({
            bufferView, componentType: 5126, count: data.length / 3, type: "VEC3",
            ...(bounds ? { min: axes.map((v) => Math.min(...v)), max: axes.map((v) => Math.max(...v)) } : {}),
        });
        return index;
    };
    const addIndices = (data: number[], vertexCount: number) => {
        const short = vertexCount <= 65536;
        const indices = short ? new Uint16Array(data) : new Uint32Array(data);
        const bufferView = addView(Buffer.from(indices.buffer), 34963);
        const index = accessors.length;
        accessors.push({ bufferView, componentType: short ? 5123 : 5125, count: data.length, type: "SCALAR" });
        return index;
    };
    const linear = (srgb: number) => srgb <= .04045 ? srgb / 12.92 : ((srgb + .055) / 1.055) ** 2.4;
    const primitives = model.map(({ vertices, faces, normals: smooth, vertexColors }, material) => {
        if (vertexColors && smooth) {
            return {
                attributes: {
                    POSITION: add(Array.from(vertices), true),
                    NORMAL: add(Array.from(smooth)),
                    COLOR_0: add(Array.from(vertexColors, linear)),
                },
                indices: addIndices(Array.from(faces), vertices.length / 3),
                material,
            };
        }
        const positions: number[] = [];
        const normals: number[] = [];
        for (let f = 0; f < faces.length; f += 3) {
            const [i, j, k] = [faces[f]!, faces[f + 1]!, faces[f + 2]!];
            const a = vec3At(vertices, i), b = vec3At(vertices, j), c = vec3At(vertices, k);
            const normal = faceNormal(a, b, c);
            positions.push(...a, ...b, ...c);
            const shade = (index: number) => smooth ? vec3At(smooth, index) : normal;
            normals.push(...shade(i), ...shade(j), ...shade(k));
        }
        return { attributes: { POSITION: add(positions, true), NORMAL: add(normals) }, material };
    });
    const materials = model.map(({ color, vertexColors }) => ({
        pbrMetallicRoughness: {
            baseColorFactor: [...[1, 3, 5].map((index) => linear(parseInt(color.slice(index, index + 2), 16) / 255)), 1],
            metallicFactor: 0,
            roughnessFactor: .87,
        },
        ...(vertexColors ? { extensions: { KHR_materials_unlit: {} } } : {}),
    }));
    const scene = {
        asset: { version: "2.0", generator },
        ...(model.some(({ vertexColors }) => vertexColors) ? { extensionsUsed: ["KHR_materials_unlit"] } : {}),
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
    return Buffer.concat([head, json, padding, bin, ...buffers]);
}
