import data from "./mira-mesh-data";
import type { Mesh, Vec3 } from "./creature-models";
import { wardrobe, type Wardrobe } from "./characters";

let source: Mesh | undefined;

function readMesh(): Mesh {
    if (source) return source;
    const bytes = Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const count = view.getUint32(0, true);
    const triangles = view.getUint32(4, true);
    const vertices: Vec3[] = [];
    const normals: Vec3[] = [];
    const vertexColors: Vec3[] = [];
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
    for (let i = 0; i < count; i++) {
        vertexColors.push([bytes[offset]! / 255, bytes[offset + 1]! / 255, bytes[offset + 2]! / 255]);
        offset += 3;
    }
    for (let i = 0; i < triangles; i++) {
        faces.push([view.getUint16(offset, true), view.getUint16(offset + 2, true), view.getUint16(offset + 4, true)]);
        offset += 6;
    }
    source = { vertices, normals, vertexColors, faces, color: "#ffffff" };
    return source;
}

function palette(hex: string | undefined, reference: Vec3): Vec3 | undefined {
    if (!hex) return undefined;
    const target = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
    return [target[0]! / reference[0], target[1]! / reference[1], target[2]! / reference[2]];
}

export function isMiraSignature(appearance: number, style: Wardrobe) {
    return appearance === 2 && style.top === 0 && style.headwear === 0 && style.face === 0 &&
        style.hairStyle === 0 && style.eyes === 0 && style.marks === 0 && style.trousers === 0 &&
        style.footwear === 0 && style.accessory === 0;
}

export function miraSignature(style: Wardrobe): Mesh {
    const mesh = readMesh();
    const coat = palette(wardrobe.coat[style.coat]?.color, [119, 119, 87]);
    const hair = palette(wardrobe.hair[style.hair]?.color, [77, 57, 48]);
    const skin = palette(wardrobe.skin[style.skin]?.color, [177, 119, 79]);
    if (!coat && !hair && !skin) return mesh;
    const vertexColors = mesh.vertexColors!.map(([r, g, b], i): Vec3 => {
        const [x, y, z] = mesh.vertices[i]!;
        const skinTone = r > g * 1.25 && g > b * 1.14 && r > .48;
        const face = y > 2.70 && y < 3.04 && Math.abs(x) < .148 && z > .015;
        const forearm = Math.abs(x) > .37 && y > 1.51 && y < 2.10;
        const jacket = y > 1.96 && y < 2.73 && r < g * 1.16 && g > b * 1.11;
        const hairTone = y > 2.15 && r < .47 && r > g * 1.09 && b < .33;
        const shade = (face || forearm) && skinTone ? skin : jacket ? coat : hairTone ? hair : undefined;
        if (!shade) return [r, g, b];
        return [Math.min(1, r * shade[0]), Math.min(1, g * shade[1]), Math.min(1, b * shade[2])];
    });
    return { ...mesh, vertexColors };
}
