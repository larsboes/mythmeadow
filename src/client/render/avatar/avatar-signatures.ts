import { characters, shoeChoice, wardrobe, type Wardrobe } from "../../../domain/characters";
import { fitFace } from "./avatar-face";
import { fitBottom } from "./avatar-bottom";
import { fitShoes, loadShoes } from "./avatar-shoes";
import { mapVec3s, rgb, type Vec3 } from "../mesh";
import { cast, castStudy, fittedLook, fittedWardrobe, signatureWardrobe, type MeshModule, type Study, type StudyName } from "./avatar-cast";
import type { FittedMesh } from "./avatar-study";
import { fitJoints } from "./avatar-tailoring";
import { fitOutfitHair, salonFit } from "./avatar-salon";
import { loadLook } from "./avatar-mesh-codec";
import { partsSwitch } from "./avatar-parts-switch";
import type { RigJoints } from "./avatar-rig";

function pigment(channels: number[]): Vec3 {
    if (channels.length !== 3 || channels.some(value => !Number.isInteger(value) || value <= 0 || value > 255)) {
        throw new Error("A dye reference requires three nonzero sRGB bytes");
    }
    return [channels[0]!, channels[1]!, channels[2]!];
}

/** Every drawn look is a fitted cast row. */
export type SignatureName = StudyName;

type Source = { load: () => Promise<MeshModule>; center: number; zoom: number; base: readonly Vec3[] };

function source(study: Study): Source {
    const { pigments, portrait } = study.recipe;
    return { load: study.load, ...portrait,
        base: [pigment(pigments[study.outfit]), pigment(pigments.hair), pigment(pigments.skin)] };
}

/** Loader, portrait framing and dye reference of every fitted look, by its cast key. */
export const signatures = Object.fromEntries(cast.map(study => [study.key, source(study)])) as Record<SignatureName, Source>;

const studyOf = (name: SignatureName) => castStudy(name)!;

/** Return the look's authored joints, adjusted by the body measurements. */
export function rigJoints(name: SignatureName, style?: Wardrobe): RigJoints {
    const joints = studyOf(name).recipe.joints;
    return style && (style.stature || style.legs) ? fitJoints(joints, style) : joints;
}

/** The generated outfits include clearance in their sprite framing. */
export function spriteFrame(name: SignatureName) {
    return studyOf(name).recipe.sprite;
}

export type AvatarDyes = { coat: Vec3; skin: Vec3; hair?: Vec3; light: number };
const natural: Vec3 = [1, 1, 1];
const meshes = new Map<SignatureName, FittedMesh[]>();

export type SignatureMeshes = ReadonlyMap<SignatureName, FittedMesh[]>;
const pending = new Map<SignatureName, Promise<FittedMesh[]>>();

/** A zero preset uses the outfit's own face. */
export function faceSource(name: SignatureName, style?: Wardrobe) {
    if (!style?.facePreset) return;
    const id = style.facePreset - 1;
    const donor = fittedLook(characters[id]!.name, signatureWardrobe(id));
    return donor && donor !== name ? donor : undefined;
}

export function hasSignatureMesh(name: SignatureName, style?: Wardrobe) {
    const donor = faceSource(name, style);
    return meshes.has(name) && (!donor || meshes.has(donor));
}

/** Dev only: assemble the look from its skinned part files when they exist, else load today's file. */
async function loadParts(name: SignatureName, module: MeshModule): Promise<FittedMesh[]> {
    const { loadPartsLook } = await import("./avatar-parts-loader");
    const parts = await loadPartsLook(name, module);
    if (parts) console.info(`${name}: assembled from skinned parts`);
    return parts ?? loadLook(module);
}

function decodeSignature(name: SignatureName): Promise<FittedMesh[]> {
    const loaded = meshes.get(name);
    if (loaded) return Promise.resolve(loaded);
    const existing = pending.get(name);
    if (existing) return existing;
    const request = Promise.all([signatures[name].load().then(module => partsSwitch ? loadParts(name, module) : loadLook(module)), loadShoes()])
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

/** The fitted look this character wears. An unfitted wardrobe resolves through its `fittedWardrobe` migration. */
export function signatureFor(appearance: number, style: Wardrobe): SignatureName {
    const character = characters[appearance] ?? characters[0];
    const key = fittedLook(character.name, fittedWardrobe(appearance, style));
    if (!key) throw new Error(`${character.name}’s signature wardrobe has no fitted look`);
    return key;
}

/** Hair paint varies by look, even when two outfits share a dye reference. */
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
    const [r, g, b] = signatures[name].base[1]!;
    const midtone = samples[Math.floor(samples.length / 2)] || (r + 2 * g + b) / 1020;
    if (mesh) hairLight.set(name, midtone);
    return midtone;
}

export function signatureDyes(name: SignatureName, style: Wardrobe, sources: SignatureMeshes = meshes): AvatarDyes {
    const [coat, , skin] = signatures[name].base;
    const hair = wardrobe.hair[style.hair]?.color;
    return { coat: palette(wardrobe.coat[style.coat]?.color, coat!),
        skin: palette(wardrobe.skin[style.skin]?.color, skin!),
        hair: hair ? rgb(hair) : undefined, light: hair ? hairMidtone(name, sources) : 1 };
}

/** Preserve ink and compress highlights instead of clipping bright dyes. */
export function dyePixel(r: number, g: number, b: number, coat: number, hair: number, skin: number, dyes: AvatarDyes): Vec3 {
    const t = (r + 2 * g + b) / (4 * dyes.light);
    const channel = (value: number, i: 0 | 1 | 2) => {
        const gain = dyes.skin[i];
        // A lift must remain monotone all the way to white, even on the darkest reference.
        const shade = value * gain / (1 + Math.max(0, gain - 1) * value);
        const tone = dyes.hair?.[i];
        const lock = tone === undefined ? value : t < 1 ? tone * t * (1.45 - .45 * t)
            : tone + (1 - tone) * (t - 1) / (t + .6);
        const result = value + value * coat * (dyes.coat[i] - 1) + skin * (shade - value) + hair * (lock - value);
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
    const study = studyOf(name);
    const parts = study.separates && style.bottom ? fitBottom(study, worn, style) :
        pair || style.independentShoes && style.footwear ? fitShoes(study, worn, pair?.key ?? style) : worn;
    const tint = style.coat || style.hair || style.skin;
    const dyes = tint && signatureDyes(name, style, sources);
    const painted = dyes ? parts.map(mesh => paintPart(mesh, dyes)) : parts;
    const styled = style.independentHair ? salonFit(study, painted, style) : fitOutfitHair(study, painted, style);
    const donor = faceSource(name, style);
    if (!donor && !(style.face || style.eyes || style.brows || style.marks)) return styled;
    const face = donor ? sources.get(donor) : kit;
    if (!face) throw new Error("Load the selected face before building a model.");
    return fitFace(study, kit[0]!, styled, style, donor ? studyOf(donor) : study, face[0]!);
}

function paintPart(mesh: FittedMesh, dyes: AvatarDyes): FittedMesh {
    // Procedural cloth and shoes already carry the chosen dye.
    if (!mesh.paintMasks || !mesh.vertexColors) return mesh;
    const masks = mesh.paintMasks;
    const vertexColors = mapVec3s(mesh.vertexColors!, (r, g, b, index) =>
        dyePixel(r, g, b, masks[3 * index]!, masks[3 * index + 1]!, masks[3 * index + 2]!, dyes));
    return { ...mesh, vertexColors };
}
