import { characters, collectionClothes, collectionHair, styleCollections, wardrobe, type Wardrobe } from "../../../domain/characters";
import type { Mesh, Vec3 } from "../creature-models";

export const signatures = {
    rowan: { load: () => import("../../../../art/characters/meshes/rowan"), center: 2.81, zoom: 2.26, base: [[154, 83, 49], [68, 51, 38], [186, 131, 87]] },
    jun: { load: () => import("../../../../art/characters/meshes/jun"), center: 2.87, zoom: 2.50, base: [[58, 76, 99], [40, 35, 32], [166, 111, 67]] },
    mira: { load: () => import("../../../../art/characters/meshes/mira"), center: 2.88, zoom: 2.55, base: [[119, 119, 87], [77, 57, 48], [177, 119, 79]] },
    "mira-autumn": { load: () => import("../../../../art/characters/meshes/mira-autumn"), center: 2.88, zoom: 2.51,
        base: [[152, 104, 73], [47, 35, 32], [178, 117, 84]] },
    kit: { load: () => import("../../../../art/characters/meshes/kit"), center: 2.85, zoom: 2.34, base: [[109, 59, 60], [119, 62, 32], [231, 170, 130]] },
    ren: { load: () => import("../../../../art/characters/meshes/ren"), center: 2.88, zoom: 2.48, base: [[65, 106, 101], [42, 38, 40], [202, 150, 109]] },
    mei: { load: () => import("../../../../art/characters/meshes/mei"), center: 2.87, zoom: 2.47, base: [[100, 68, 87], [43, 34, 42], [218, 163, 125]] },
    "rowan-autumn": { load: () => import("../../../../art/characters/meshes/rowan-autumn"), center: 2.88, zoom: 2.42, base: [[152, 104, 73], [62, 45, 37], [185, 132, 87]] },
    "jun-autumn": { load: () => import("../../../../art/characters/meshes/jun-autumn"), center: 2.88, zoom: 2.44, base: [[152, 104, 73], [40, 35, 32], [166, 111, 67]] },
    "kit-autumn": { load: () => import("../../../../art/characters/meshes/kit-autumn"), center: 2.87, zoom: 2.44, base: [[152, 104, 73], [104, 56, 34], [231, 170, 130]] },
    "ren-autumn": { load: () => import("../../../../art/characters/meshes/ren-autumn"), center: 2.88, zoom: 2.44, base: [[152, 104, 73], [42, 38, 40], [202, 150, 109]] },
    "mei-autumn": { load: () => import("../../../../art/characters/meshes/mei-autumn"), center: 2.87, zoom: 2.44, base: [[152, 104, 73], [43, 34, 42], [218, 163, 125]] },
    "rowan-personal": { load: () => import("../../../../art/characters/meshes/rowan-personal"), center: 2.89, zoom: 2.47, base: [[146, 69, 47], [62, 45, 37], [185, 132, 87]] },
    "jun-personal": { load: () => import("../../../../art/characters/meshes/jun-personal"), center: 2.89, zoom: 2.47, base: [[61, 94, 118], [40, 35, 32], [166, 111, 67]] },
    "mira-personal": { load: () => import("../../../../art/characters/meshes/mira-personal"), center: 2.89, zoom: 2.47, base: [[30, 79, 76], [47, 35, 32], [178, 117, 84]] },
    "kit-personal": { load: () => import("../../../../art/characters/meshes/kit-personal"), center: 2.89, zoom: 2.47, base: [[98, 61, 82], [104, 56, 34], [231, 170, 130]] },
    "ren-personal": { load: () => import("../../../../art/characters/meshes/ren-personal"), center: 2.89, zoom: 2.47, base: [[95, 111, 80], [42, 38, 40], [202, 150, 109]] },
    "mei-personal": { load: () => import("../../../../art/characters/meshes/mei-personal"), center: 2.89, zoom: 2.47, base: [[172, 86, 79], [43, 34, 42], [218, 163, 125]] },
} as const;

export type SignatureName = keyof typeof signatures;
export type AvatarDyes = readonly [coat: Vec3, hair: Vec3, skin: Vec3];
const natural: Vec3 = [1, 1, 1];
const meshes = new Map<SignatureName, Mesh>();

const pending = new Map<SignatureName, Promise<void>>();

export function hasSignatureMesh(name: SignatureName) {
    return meshes.has(name);
}

export function loadSignatureMesh(name: SignatureName): Promise<void> {
    if (meshes.has(name)) return Promise.resolve();
    const existing = pending.get(name);
    if (existing) return existing;
    const request = signatures[name].load()
        .then(({ default: data }) => { meshes.set(name, decodeMesh(data)); })
        .finally(() => pending.delete(name));
    pending.set(name, request);
    return request;
}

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
    return { vertices, normals, vertexColors, paintMasks, faces, color: "#ffffff" };
}

function palette(hex: string | undefined, reference: Vec3): Vec3 {
    if (!hex) return natural;
    const ratio = (channel: 0 | 1 | 2) =>
        parseInt(hex.slice(channel * 2 + 1, channel * 2 + 3), 16) / reference[channel];
    return [ratio(0), ratio(1), ratio(2)];
}

type BaseSignature = Exclude<SignatureName, `${string}-${"autumn" | "personal"}`>;
const autumn = styleCollections[0];
const personal = styleCollections[3];

export function signatureFor(appearance: number): BaseSignature | undefined;
export function signatureFor(appearance: number, style: Wardrobe): SignatureName | undefined;
export function signatureFor(appearance: number, style?: Wardrobe): SignatureName | undefined {
    const character = characters[appearance];
    if (!character) return undefined;
    const name = character.name.toLowerCase() as BaseSignature;
    if (style?.top === personal.clothes.top && !style.onePiece) return `${name}-personal`;
    if (style && (style.top > 0 || style.headwear > 0 || style.hairStyle > 0 || style.onePiece > 0)) return `${name}-autumn`;
    return name;
}

export function overlaysFor(appearance: number, style: Wardrobe, signature: SignatureName): Wardrobe {
    if (signature.endsWith("-autumn")) {
        const isAutumnPreset = style.top === autumn.clothes.top &&
            style.trousers === autumn.clothes.trousers && style.footwear === autumn.clothes.footwear &&
            style.headwear === autumn.clothes.headwear && style.accessory === autumn.clothes.accessory && !style.bottom && !style.onePiece && !style.shoeDye &&
            style.hairStyle === collectionHair(autumn, appearance).hairStyle;
        if (isAutumnPreset) {
            return { ...style, top: 0, headwear: 0, hairStyle: 0, trousers: 0, footwear: 0, accessory: 0 };
        }
        const clothes = autumn.clothes;
        return {
            ...style,
            top: style.top === clothes.top && !style.onePiece ? 0 : style.top,
            trousers: style.trousers === clothes.trousers && !style.bottom ? 0 : style.trousers,
            footwear: style.footwear === clothes.footwear && !style.shoeDye ? 0 : style.footwear,
        };
    }
    if (!signature.endsWith("-personal")) return style;
    const outfit = collectionClothes(personal, appearance);
    const hair = collectionHair(personal, appearance);
    return {
        ...style, top: 0,
        headwear: style.headwear === outfit.headwear ? 0 : style.headwear,
        hairStyle: style.hairStyle === hair.hairStyle ? 0 : style.hairStyle,
        footwear: style.footwear === outfit.footwear ? 0 : style.footwear,
        accessory: style.accessory === outfit.accessory ? 0 : style.accessory,
    };
}

/** Cover the original hair paint when a fitted hairstyle or hat is active. */
export function surfaceWardrobe(appearance: number, style: Wardrobe, signature: SignatureName): Wardrobe {
    if (signature.endsWith("-autumn")) return style;
    const overlays = overlaysFor(appearance, style, signature);
    return overlays.hairStyle || overlays.headwear ? { ...style, hair: 0 } : style;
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
    const mesh = meshes.get(name);
    if (!mesh) throw new Error(`Avatar mesh ${name} must be loaded before building a model.`);
    if (!style.coat && !style.hair && !style.skin) return mesh;
    const dyes = signatureDyes(name, style);
    const vertexColors = mesh.vertexColors!.map(([r, g, b], index): Vec3 => {
        const [coat, hair, skin] = mesh.paintMasks![index]!;
        return [dyeChannel(r, coat, hair, skin, dyes, 0),
            dyeChannel(g, coat, hair, skin, dyes, 1), dyeChannel(b, coat, hair, skin, dyes, 2)];
    });
    return { ...mesh, vertexColors };
}
