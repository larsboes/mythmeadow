import rowan from "./art/characters/meshes/rowan";
import jun from "./art/characters/meshes/jun";
import mira from "./art/characters/meshes/mira";
import miraAutumn from "./art/characters/meshes/mira-autumn";
import kit from "./art/characters/meshes/kit";
import { characters, styleCollections, wardrobe, type Wardrobe } from "./characters";
import type { Mesh, Vec3 } from "./creature-models";

export const signatures = {
    rowan: { data: rowan, center: 2.81, zoom: 2.26, base: [[154, 83, 49], [68, 51, 38], [186, 131, 87]] },
    jun: { data: jun, center: 2.87, zoom: 2.50, base: [[58, 76, 99], [40, 35, 32], [166, 111, 67]] },
    mira: { data: mira, center: 2.88, zoom: 2.55, base: [[119, 119, 87], [77, 57, 48], [177, 119, 79]] },
    "mira-autumn": { data: miraAutumn, center: 2.88, zoom: 2.51,
        base: [[152, 104, 73], [47, 35, 32], [178, 117, 84]] },
    kit: { data: kit, center: 2.85, zoom: 2.34, base: [[109, 59, 60], [119, 62, 32], [231, 170, 130]] },
} as const;

export type SignatureName = keyof typeof signatures;
export type AvatarDyes = readonly [coat: Vec3, hair: Vec3, skin: Vec3];
const natural: Vec3 = [1, 1, 1];
const meshes = new Map<SignatureName, Mesh>();

function readMesh(name: SignatureName): Mesh {
    const cached = meshes.get(name);
    if (cached) return cached;
    const bytes = Uint8Array.from(atob(signatures[name].data), (byte) => byte.charCodeAt(0));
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
    const mesh = { vertices, normals, vertexColors, paintMasks, faces, color: "#ffffff" };
    meshes.set(name, mesh);
    return mesh;
}

function palette(hex: string | undefined, reference: Vec3): Vec3 {
    if (!hex) return natural;
    const ratio = (channel: 0 | 1 | 2) =>
        parseInt(hex.slice(channel * 2 + 1, channel * 2 + 3), 16) / reference[channel];
    return [ratio(0), ratio(1), ratio(2)];
}

type BaseSignature = Exclude<SignatureName, "mira-autumn">;

export function signatureFor(appearance: number): BaseSignature | undefined;
export function signatureFor(appearance: number, style: Wardrobe): SignatureName | undefined;
export function signatureFor(appearance: number, style?: Wardrobe): SignatureName | undefined {
    const character = characters[appearance];
    const autumn = styleCollections[0];
    if (character?.name === "Mira" && style && style.top === autumn.clothes.top &&
        style.trousers === autumn.clothes.trousers && style.footwear === autumn.clothes.footwear &&
        style.headwear === autumn.clothes.headwear && style.accessory === autumn.clothes.accessory &&
        style.hairStyle === autumn.hair.hairStyle) return "mira-autumn";
    if (character) return character.name.toLowerCase() as BaseSignature;
}

/** Original hair is covered when a fitted hairstyle or headwear is active. */
export function surfaceWardrobe(style: Wardrobe, signature: SignatureName): Wardrobe {
    if (signature === "mira-autumn") return style.coat === styleCollections[0].clothes.coat ? { ...style, coat: 0 } : style;
    return style.hairStyle || style.headwear ? { ...style, hair: 0 } : style;
}

export function signatureDyes(name: SignatureName, style: Wardrobe): AvatarDyes {
    const [coat, hair, skin] = signatures[name].base;
    return [palette(wardrobe.coat[style.coat]?.color, coat),
        palette(wardrobe.hair[style.hair]?.color, hair),
        palette(wardrobe.skin[style.skin]?.color, skin)];
}

export function dyeChannel(value: number, coat: number, hair: number, skin: number,
    dyes: AvatarDyes, channel: 0 | 1 | 2,
) {
    return Math.max(0, Math.min(1, value * (1 + coat * (dyes[0][channel] - 1) +
        hair * (dyes[1][channel] - 1) + skin * (dyes[2][channel] - 1))));
}

export function signatureMesh(name: SignatureName, style: Wardrobe): Mesh {
    const mesh = readMesh(name);
    if (!style.coat && !style.hair && !style.skin) return mesh;
    const dyes = signatureDyes(name, style);
    const vertexColors = mesh.vertexColors!.map(([r, g, b], index): Vec3 => {
        const [coat, hair, skin] = mesh.paintMasks![index]!;
        return [dyeChannel(r, coat, hair, skin, dyes, 0),
            dyeChannel(g, coat, hair, skin, dyes, 1), dyeChannel(b, coat, hair, skin, dyes, 2)];
    });
    return { ...mesh, vertexColors };
}
