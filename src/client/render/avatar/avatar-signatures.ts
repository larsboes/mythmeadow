import { characters, collectionClothes, collectionHair, styleCollections, wardrobe, type Wardrobe } from "../../../domain/characters";
import { adjustment } from "../../../domain/tailoring";
import { rgb, type Vec3 } from "../mesh";
import mira from "../../../../art/characters/mira-study.json";
import mei from "../../../../art/characters/mei-faire.json";
import survey from "../../../../art/characters/kit-survey.json";
import scout from "../../../../art/characters/jun-scout.json";
import orchard from "../../../../art/characters/ren-orchard.json";
import keeper from "../../../../art/characters/rowan-keeper.json";
import { junStudyFor, kitStudyFor, meiStudyFor, miraStudyFor, renStudyFor, rowanStudyFor, type FittedMesh } from "./avatar-study";
import { fitJoints } from "./avatar-tailoring";
import { decodeLook } from "./avatar-mesh-codec";
import { standardJoints, type RigJoints } from "./avatar-rig";

function pigment(channels: number[]): Vec3 {
    if (channels.length !== 3 || channels.some(value => !Number.isInteger(value) || value <= 0 || value > 255)) {
        throw new Error("A dye reference requires three nonzero sRGB bytes");
    }
    return [channels[0]!, channels[1]!, channels[2]!];
}

// Vite removes the optional imports from ordinary production builds, including the sprite worker.
// Local `bun run dev` enables the Blender cast automatically unless VITE_AVATAR_STUDY overrides it.
const devCast = import.meta.env.DEV && !import.meta.env.VITE_AVATAR_STUDY;
const study = devCast || import.meta.env.VITE_AVATAR_STUDY === "mira" || import.meta.env.VITE_AVATAR_STUDY === "cast" ? {
    "mira-study": { load: () => import("../../../../art/characters/meshes/mira-study"), ...mira.portrait,
        base: [pigment(mira.pigments.coat), pigment(mira.pigments.hair), pigment(mira.pigments.skin)] },
    "mira-promenade": { load: () => import("../../../../art/characters/meshes/mira-promenade"), ...mira.portrait,
        base: [pigment(mira.pigments.skirt), pigment(mira.pigments.hair), pigment(mira.pigments.skin)] },
} as const : undefined;

const faire = devCast || import.meta.env.VITE_AVATAR_STUDY === "mei" || import.meta.env.VITE_AVATAR_STUDY === "cast" ? {
    "mei-faire": { load: () => import("../../../../art/characters/meshes/mei-faire"), ...mei.portrait,
        base: [pigment(mei.pigments.skirt), pigment(mei.pigments.hair), pigment(mei.pigments.skin)] },
} as const : undefined;

const mapmaker = devCast || import.meta.env.VITE_AVATAR_STUDY === "kit" || import.meta.env.VITE_AVATAR_STUDY === "cast" ? {
    "kit-survey": { load: () => import("../../../../art/characters/meshes/kit-survey"), ...survey.portrait,
        base: [pigment(survey.pigments.coat), pigment(survey.pigments.hair), pigment(survey.pigments.skin)] },
} as const : undefined;

const trailScout = devCast || import.meta.env.VITE_AVATAR_STUDY === "jun" || import.meta.env.VITE_AVATAR_STUDY === "cast" ? {
    "jun-scout": { load: () => import("../../../../art/characters/meshes/jun-scout"), ...scout.portrait,
        base: [pigment(scout.pigments.coat), pigment(scout.pigments.hair), pigment(scout.pigments.skin)] },
} as const : undefined;

const apprentice = devCast || import.meta.env.VITE_AVATAR_STUDY === "ren" || import.meta.env.VITE_AVATAR_STUDY === "cast" ? {
    "ren-orchard": { load: () => import("../../../../art/characters/meshes/ren-orchard"), ...orchard.portrait,
        base: [pigment(orchard.pigments.coat), pigment(orchard.pigments.hair), pigment(orchard.pigments.skin)] },
} as const : undefined;

const orchardKeeper = devCast || import.meta.env.VITE_AVATAR_STUDY === "rowan" || import.meta.env.VITE_AVATAR_STUDY === "cast" ? {
    "rowan-keeper": { load: () => import("../../../../art/characters/meshes/rowan-keeper"), ...keeper.portrait,
        base: [pigment(keeper.pigments.coat), pigment(keeper.pigments.hair), pigment(keeper.pigments.skin)] },
} as const : undefined;

export const signatures = {
    ...study, ...faire, ...mapmaker, ...trailScout, ...apprentice, ...orchardKeeper,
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

type Fit = { joints: RigJoints; sprite: { center: number; zoom: number } };
const fits: Partial<Record<SignatureName, Fit>> = {
    "mira-study": mira,
    "mira-promenade": mira,
    "mei-faire": mei,
    "kit-survey": survey,
    "jun-scout": scout,
    "ren-orchard": orchard,
    "rowan-keeper": keeper,
};

/** Return the look's authored joints, or the shared rig's default joints. */
export function rigJoints(name: SignatureName, style?: Wardrobe): RigJoints {
    const joints = fits[name]?.joints ?? standardJoints;
    return style && (style.stature || style.legs) ? fitJoints(joints, style) : joints;
}

// Reserve the same border at every height. Undo that padding around the
// bitmap center at draw time so the slider changes height, not camera zoom.
const padding = 1.16;
const illustratedFrame = { center: 1.43, zoom: .61 / padding, padding };
/** The generated outfits already include clearance in their sprite framing. */
export function spriteFrame(name: SignatureName) {
    return fits[name] ? { ...fits[name].sprite, padding: 1 } : illustratedFrame;
}

export type AvatarDyes = { coat: Vec3; skin: Vec3; hair?: Vec3; copper?: boolean; light: number; highlights: number };
const natural: Vec3 = [1, 1, 1];
const meshes = new Map<SignatureName, FittedMesh[]>();

const pending = new Map<SignatureName, Promise<void>>();

export function hasSignatureMesh(name: SignatureName) {
    return meshes.has(name);
}

function sourceFor(name: SignatureName) {
    const source = signatures[name];
    if (!source) throw new Error(`Unavailable avatar signature: ${name}`);
    return source;
}

export function loadSignatureMesh(name: SignatureName): Promise<void> {
    if (meshes.has(name)) return Promise.resolve();
    const existing = pending.get(name);
    if (existing) return existing;
    const request = sourceFor(name).load()
        .then(({ default: data }) => { meshes.set(name, decodeLook(data)); })
        .finally(() => pending.delete(name));
    pending.set(name, request);
    return request;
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
    if (study && name === "mira" && style) {
        const fitted = miraStudyFor(style);
        if (fitted) return fitted;
    }
    if (mapmaker && name === "kit" && style && kitStudyFor(style)) return "kit-survey";
    if (trailScout && name === "jun" && style && junStudyFor(style)) return "jun-scout";
    if (apprentice && name === "ren" && style && renStudyFor(style)) return "ren-orchard";
    if (orchardKeeper && name === "rowan" && style && rowanStudyFor(style)) return "rowan-keeper";
    if (faire && name === "mei" && style && meiStudyFor(style)) return "mei-faire";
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

/** Hair paint varies by drawing, even when two outfits share a dye reference. */
const hairLight = new Map<SignatureName, number>();
function hairMidtone(name: SignatureName) {
    const cached = hairLight.get(name);
    if (cached) return cached;
    const mesh = meshes.get(name)?.[0];
    const samples: number[] = [];
    mesh?.vertexColors?.forEach(([r, g, b], i) => {
        if (mesh.paintMasks![i]![1] > .6) samples.push((r + 2 * g + b) / 4);
    });
    samples.sort((a, b) => a - b);
    const [r, g, b] = sourceFor(name).base[1];
    const midtone = samples[Math.floor(samples.length / 2)] || (r + 2 * g + b) / 1020;
    if (mesh) hairLight.set(name, midtone);
    return midtone;
}

export function signatureDyes(name: SignatureName, style: Wardrobe): AvatarDyes {
    const [coat, source, skin] = sourceFor(name).base;
    const hair = wardrobe.hair[style.hair]?.color;
    return { coat: palette(wardrobe.coat[style.coat]?.color, coat),
        skin: palette(wardrobe.skin[style.skin]?.color, skin),
        hair: hair ? rgb(hair) : undefined, light: hair ? hairMidtone(name) : 1,
        copper: source[0] > 1.65 * source[1],
        highlights: fits[name] ? 0 : adjustment(style.highlights) };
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
export function signatureParts(name: SignatureName, style: Wardrobe): FittedMesh[] {
    const kit = meshes.get(name);
    if (!kit) throw new Error(`Avatar mesh ${name} must be loaded before building a model.`);
    const parts = kit.some(part => part.wear) ? kit.filter(part => !part.wear || part.wear(style)) : kit;
    if (!style.coat && !style.hair && !style.skin && (!style.highlights || fits[name])) return parts;
    const dyes = signatureDyes(name, style);
    return parts.map(mesh => paintPart(mesh, dyes));
}

function paintPart(mesh: FittedMesh, dyes: AvatarDyes): FittedMesh {
    const vertexColors = mesh.vertexColors!.map(([r, g, b], index): Vec3 => {
        const [coat, hair, skin] = mesh.paintMasks![index]!;
        return dyePixel(r, g, b, coat, hair, skin, dyes);
    });
    return { ...mesh, vertexColors };
}
