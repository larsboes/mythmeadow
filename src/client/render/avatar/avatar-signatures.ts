import { characters, collectionClothes, collectionHair, shoeChoice, styleCollections, wardrobe, type Wardrobe } from "../../../domain/characters";
import { fitFace } from "./avatar-face";
import { fitBottom } from "./avatar-bottom";
import { fitShoes, loadShoes } from "./avatar-shoes";
import { excursionLook, travelLook } from "./avatar-travel";
import { nordicLook } from "./avatar-nordic";
import { adjustment } from "../../../domain/tailoring";
import { mapVec3s, rgb, type Vec3 } from "../mesh";
import { cast, castEnabled, castStudy, fittedLook, signatureWardrobe, type MeshModule, type StudyName } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";
import { fitJoints } from "./avatar-tailoring";
import { fitOutfitHair, salonFit } from "./avatar-salon";
import { loadLook } from "./avatar-mesh-codec";
import { standardJoints, type RigJoints } from "./avatar-rig";

function pigment(channels: number[]): Vec3 {
    if (channels.length !== 3 || channels.some(value => !Number.isInteger(value) || value <= 0 || value > 255)) {
        throw new Error("A dye reference requires three nonzero sRGB bytes");
    }
    return [channels[0]!, channels[1]!, channels[2]!];
}

type Source = { load: () => Promise<MeshModule>; center: number; zoom: number; base: readonly Vec3[] };

const fitted: Partial<Record<StudyName, Source>> = Object.fromEntries(cast.filter(study => castEnabled(study.character)).map(study => {
    const { pigments, portrait } = study.recipe;
    return [study.key, { load: study.load, ...portrait,
        base: [pigment(pigments[study.outfit]), pigment(pigments.hair), pigment(pigments.skin)] }];
}));

export const signatures = {
    ...fitted,
    "linnea": { load: () => import("../../../../art/characters/meshes/linnea"), center: 2.88, zoom: 2.48,
        base: [[194, 212, 228], [218, 186, 141], [241, 195, 161]] },
    "linnea-autumn": { load: () => import("../../../../art/characters/meshes/linnea-autumn"), center: 2.88, zoom: 2.48,
        base: [[191, 144, 104], [218, 186, 141], [241, 195, 161]] },
    "linnea-personal": { load: () => import("../../../../art/characters/meshes/linnea-personal"), center: 2.88, zoom: 2.48,
        base: [[107, 170, 164], [218, 186, 141], [241, 195, 161]] },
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

/** Illustrated cuts whose locks extend past the cheek on the registered turnaround. */
export function hairProjection(signature?: SignatureName) {
    if (signature === "kit-autumn" || signature === "kit-personal") return "curls";
    if (signature === "linnea" || signature === "linnea-autumn" || signature === "linnea-personal" ||
        signature === "mira-autumn" || signature === "mei-autumn" || signature === "mei" ||
        signature === "mira-personal" || signature === "mei-personal") return "long";
    return "standard";
}

/** A Blender look carries its own joints and sprite framing; illustrated bases use the shared rig. */
const fitFor = (name: SignatureName) => castStudy(name)?.recipe;

/** Return the look's authored joints, or the shared rig's default joints. */
export function rigJoints(name: SignatureName, style?: Wardrobe): RigJoints {
    const joints = fitFor(name)?.joints ?? standardJoints;
    return style && (style.stature || style.legs) ? fitJoints(joints, style) : joints;
}

// Reserve the same border at every height. Undo that padding around the
// bitmap center at draw time so the slider changes height, not camera zoom.
const padding = 1.16;
const illustratedFrame = { center: 1.43, zoom: .61 / padding, padding };
/** The generated outfits already include clearance in their sprite framing. */
export function spriteFrame(name: SignatureName) {
    const fit = fitFor(name);
    return fit ? { ...fit.sprite, padding: 1 } : illustratedFrame;
}

export type AvatarDyes = { coat: Vec3; skin: Vec3; hair?: Vec3; copper?: boolean; light: number; highlights: number };
const natural: Vec3 = [1, 1, 1];
const meshes = new Map<SignatureName, FittedMesh[]>();

export type SignatureMeshes = ReadonlyMap<SignatureName, FittedMesh[]>;
const pending = new Map<SignatureName, Promise<FittedMesh[]>>();

/** A zero preset uses the outfit's own face. Only fitted bodies have a removable portrait. */
export function faceSource(name: SignatureName, style?: Wardrobe) {
    if (!style?.facePreset || !castStudy(name)) return;
    const id = style.facePreset - 1;
    const donor = fittedLook(characters[id]!.name, signatureWardrobe(id));
    return donor && donor !== name && donor in signatures ? donor : undefined;
}

export function hasSignatureMesh(name: SignatureName, style?: Wardrobe) {
    const donor = faceSource(name, style);
    return meshes.has(name) && (!donor || meshes.has(donor));
}

function sourceFor(name: SignatureName) {
    const source = signatures[name];
    if (!source) throw new Error(`Unavailable avatar signature: ${name}`);
    return source;
}

function decodeSignature(name: SignatureName): Promise<FittedMesh[]> {
    const loaded = meshes.get(name);
    if (loaded) return Promise.resolve(loaded);
    const existing = pending.get(name);
    if (existing) return existing;
    const request = Promise.all([sourceFor(name).load().then(loadLook), castStudy(name) && loadShoes()])
        .then(([parts]) => parts)
        .finally(() => pending.delete(name));
    pending.set(name, request);
    return request;
}

/** Share in-flight decodes, but let a 3D build release its source meshes after the last pose. */
export async function loadLookMeshes(name: SignatureName, style?: Wardrobe): Promise<SignatureMeshes> {
    const donor = faceSource(name, style);
    const names = donor ? [name, donor] : [name];
    return new Map(await Promise.all(names.map(async key => [key, await decodeSignature(key)] as const)));
}

/** Retain decoded parts for synchronous wardrobe previews and repeated sprite bakes. */
export async function loadSignatureMesh(name: SignatureName, style?: Wardrobe): Promise<void> {
    if (hasSignatureMesh(name, style)) return;
    for (const [key, parts] of await loadLookMeshes(name, style)) meshes.set(key, parts);
}

/**
 * Serial offline jobs can visit the whole cast without retaining every decoded mesh.
 * Leave previously loaded looks alone. Never run this alongside a live scene or another job.
 */
export async function withOfflineSignature<T>(name: SignatureName, use: () => T): Promise<T> {
    const owned = !meshes.has(name) && !pending.has(name);
    await loadSignatureMesh(name);
    try {
        return await use();
    } finally {
        if (owned) {
            meshes.delete(name);
            hairLight.delete(name);
        }
    }
}

function palette(hex: string | undefined, reference: Vec3): Vec3 {
    if (!hex) return natural;
    const ratio = (channel: 0 | 1 | 2) =>
        parseInt(hex.slice(channel * 2 + 1, channel * 2 + 3), 16) / reference[channel];
    return [ratio(0), ratio(1), ratio(2)];
}

type BaseSignature = Lowercase<typeof characters[number]["name"]>;
const autumn = styleCollections[0];
const personal = styleCollections[3];

export function signatureFor(appearance: number): BaseSignature | undefined;
export function signatureFor(appearance: number, style: Wardrobe): SignatureName | undefined;
export function signatureFor(appearance: number, style?: Wardrobe): SignatureName | undefined {
    const character = characters[appearance];
    if (!character) return undefined;
    const name = character.name.toLowerCase() as BaseSignature;
    const fitted = style && fittedLook(character.name, style);
    if (fitted && fitted in signatures) return fitted;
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
        const collection = nordicLook(style) ?? travelLook(style) ?? excursionLook(style);
        return {
            ...style,
            top: style.top === clothes.top && !style.onePiece ? 0 : collection?.overlay ?? style.top,
            trousers: style.trousers === clothes.trousers && !style.bottom ? 0 : style.trousers,
            footwear: style.footwear === clothes.footwear && !style.shoeDye && !style.bottom ? 0 : style.footwear,
        };
    }
    if (!signature.endsWith("-personal")) return style;
    const outfit = collectionClothes(personal, appearance);
    const hair = collectionHair(personal, appearance);
    return {
        ...style, top: 0,
        headwear: style.headwear === outfit.headwear ? 0 : style.headwear,
        hairStyle: style.hairStyle === hair.hairStyle ? 0 : style.hairStyle,
        footwear: style.footwear === outfit.footwear && !style.shoeDye && !style.bottom ? 0 : style.footwear,
        accessory: style.accessory === outfit.accessory ? 0 : style.accessory,
    };
}

/** Hair paint varies by drawing, even when two outfits share a dye reference. */
const hairLight = new Map<SignatureName, number>();
function hairMidtone(name: SignatureName, sources: SignatureMeshes) {
    const cached = hairLight.get(name);
    if (cached) return cached;
    const mesh = sources.get(name)?.[0];
    const samples: number[] = [];
    const colors = mesh?.vertexColors, masks = mesh?.paintMasks;
    if (colors && masks) {
        for (let o = 0; o < colors.length; o += 3) {
            if (masks[o + 1]! > .6) samples.push((colors[o]! + 2 * colors[o + 1]! + colors[o + 2]!) / 4);
        }
    }
    samples.sort((a, b) => a - b);
    const [r, g, b] = sourceFor(name).base[1];
    const midtone = samples[Math.floor(samples.length / 2)] || (r + 2 * g + b) / 1020;
    if (mesh) hairLight.set(name, midtone);
    return midtone;
}

export function signatureDyes(name: SignatureName, style: Wardrobe, sources: SignatureMeshes = meshes): AvatarDyes {
    const [coat, source, skin] = sourceFor(name).base;
    const hair = wardrobe.hair[style.hair]?.color;
    return { coat: palette(wardrobe.coat[style.coat]?.color, coat),
        skin: palette(wardrobe.skin[style.skin]?.color, skin),
        hair: hair ? rgb(hair) : undefined, light: hair ? hairMidtone(name, sources) : 1,
        copper: source[0] > 1.65 * source[1],
        highlights: fitFor(name) ? 0 : adjustment(style.highlights) };
}

/** Keep in sync with the preview shader. Preserve ink and compress highlights instead of clipping bright dyes. */
export function dyePixel(r: number, g: number, b: number, coat: number, hair: number, skin: number, dyes: AvatarDyes): Vec3 {
    const t = (r + 2 * g + b) / (4 * dyes.light);
    const shine = dyes.highlights * (.14 + .26 * Math.min(1, g * 2));
    const channel = (value: number, i: 0 | 1 | 2) => {
        const gain = dyes.skin[i];
        // A lift must remain monotone all the way to white, even on the darkest reference.
        const shade = value * gain / (1 + Math.max(0, gain - 1) * value);
        const tone = dyes.hair?.[i];
        const lock = tone === undefined ? value : t < 1 ? tone * t * (1.45 - .45 * t)
            : tone + (1 - tone) * (t - 1) / (t + .6);
        const result = value + value * coat * (dyes.coat[i] - 1) + skin * (shade - value) +
            hair * (lock * (1 + shine) - value);
        return Math.max(0, Math.min(1, result));
    };
    return [channel(r, 0), channel(g, 1), channel(b, 2)];
}

/** Return the complete rest pose; dye each part without changing its rig or geometry. */
export function signatureParts(name: SignatureName, style: Wardrobe, sources: SignatureMeshes = meshes): FittedMesh[] {
    const kit = sources.get(name);
    if (!kit) throw new Error(`Avatar mesh ${name} must be loaded before building a model.`);
    const worn = kit.some(part => part.wear) ? kit.filter(part => !part.wear || part.wear(style)) : kit;
    const pair = shoeChoice(style.footwear);
    const study = castStudy(name);
    const parts = study?.separates && style.bottom ? fitBottom(study, worn, style) :
        study && (pair || style.independentShoes && style.footwear) ? fitShoes(study, worn, pair?.key ?? style) : worn;
    const tint = style.coat || style.hair || style.skin || (style.highlights && !study);
    const dyes = tint && signatureDyes(name, style, sources);
    const painted = dyes ? parts.map(mesh => paintPart(mesh, dyes)) : parts;
    if (!study) return painted;
    const styled = style.independentHair ? salonFit(study, painted, style) : fitOutfitHair(study, painted, style);
    const donor = faceSource(name, style);
    if (!donor && !(style.face || style.eyes || style.brows || style.marks)) return styled;
    const source = donor ? sources.get(donor) : kit;
    if (!source) throw new Error("Load the selected face before building a model.");
    return fitFace(study, kit[0]!, styled, style, donor ? castStudy(donor)! : study, source[0]!);
}

function paintPart(mesh: FittedMesh, dyes: AvatarDyes): FittedMesh {
    // Procedural cloth and shoes already carry the chosen dye.
    if (!mesh.paintMasks || !mesh.vertexColors) return mesh;
    const masks = mesh.paintMasks;
    const vertexColors = mapVec3s(mesh.vertexColors!, (r, g, b, index) =>
        dyePixel(r, g, b, masks[3 * index]!, masks[3 * index + 1]!, masks[3 * index + 2]!, dyes));
    return { ...mesh, vertexColors };
}
