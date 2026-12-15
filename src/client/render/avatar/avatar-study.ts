import { miraCut, travelLook, type travelLooks } from "./avatar-travel";
import { blowout, nordicLook, type nordicLooks } from "./avatar-nordic";
import { characters, collectionWardrobe, defaultWardrobe, styleCollections, wardrobe, wardrobeFields, type Wardrobe, type WardrobeField } from "../../../domain/characters";
import { ellipsoid, thread, type Vec3 } from "../mesh";
import type { RigMesh } from "./avatar-rig";

// Each entry maps a saved choice to a fitting. The older accessory slot can
// also select jewelry, so resolve both spellings before adding any meshes.
type Fittings = Partial<Record<number, "pendant" | "choker" | "drops" | "studs" | "none">>;
const fittings: Partial<Record<WardrobeField, Fittings>> = {
    accessory: { 1: "none", 2: "pendant", 8: "drops", 9: "choker" },
    earrings: { 1: "drops", 2: "studs" },
    neckwear: { 2: "pendant", 3: "choker" },
};

// Market Promenade owns the saved choices. The fitted set also accepts
// bare heads, ankle boots and the independent bag and skirt controls.
const market = styleCollections.find(set => set.id === "market-promenade")!;
const { clothes, hair } = market;
const summer: Partial<Record<WardrobeField, readonly number[]>> = {
    top: [clothes.top], hairStyle: [hair.hairStyle], trousers: [clothes.trousers], bottom: [1],
    footwear: [1, clothes.footwear], headwear: [1, clothes.headwear], accessory: [clothes.accessory], bag: [1],
};

function supported(field: WardrobeField, value: number, promenade: boolean) {
    return !value || field === "coat" || field === "hair" || field === "skin" || field === "shoeDye" ||
        fittings[field]?.[value] !== undefined || (promenade && summer[field]?.includes(value));
}

/** Mira's fitted look for this wardrobe; unsupported combinations keep the illustrated wardrobe. */
export function miraLook(style: Wardrobe): "study" | "promenade" | undefined {
    const promenade = style.top === clothes.top;
    const fits = wardrobeFields.every(field => supported(field, style[field], promenade));
    if (fits) return promenade ? "promenade" : "study";
}

/** Preserve compatible dyes, jewelry and accessories when switching fitted outfits. */
export function dressMira(style: Wardrobe, promenade: boolean) {
    for (const field of wardrobeFields) {
        if (!supported(field, style[field], promenade)) style[field] = defaultWardrobe[field];
    }
    if (promenade) Object.assign(style, { top: clothes.top, ...hair });
}

const mei = characters.findIndex(character => character.name === "Mei");
const seedFaire = collectionWardrobe(styleCollections[3], mei);

function faireField(field: WardrobeField, value: number) {
    if (value === seedFaire[field]) return true;
    if (field === "accessory") return fittings.accessory?.[value] === "drops";
    return field === "hair" || field === "skin" || field === "coat" || field === "shoeDye" ||
        (field === "earrings" && fittings.earrings?.[value] !== undefined);
}

/** Seed Faire has its own hair and collar. Other haircuts or neckwear need the illustrated base. */
export function fitsFaire(style: Wardrobe) {
    return wardrobeFields.every(field => faireField(field, style[field]));
}

/** Restore the complete cut while keeping compatible pigments and jewelry. */
export function dressMei(style: Wardrobe) {
    for (const field of wardrobeFields) {
        if (!faireField(field, style[field])) style[field] = seedFaire[field];
    }
}

function signatureField(field: WardrobeField, value: number) {
    return !value || field === "coat" || field === "skin" || field === "hair" || field === "shoeDye";
}

/**
 * Kit, Jun, Ren and Rowan each have one signature outfit: the character's default wardrobe.
 * Only dyes may change; any other garment needs the illustrated base.
 */
export function wearsSignature(style: Wardrobe) {
    return wardrobeFields.every(field => signatureField(field, style[field]));
}

/** Restore the signature outfit without clearing dyes or measurements. */
export function dressSignature(style: Wardrobe) {
    for (const field of wardrobeFields) {
        if (!signatureField(field, style[field])) style[field] = defaultWardrobe[field];
    }
}

/** Preserve dyes, fit and an equipped boater. Never add a paid hat when choosing a cut. */
export function travelCut(row: typeof travelLooks[number]) {
    const accepts = (field: WardrobeField, value: number) => signatureField(field, value) ||
        fittings[field]?.[value] !== undefined || (field === "headwear" && (value === 1 || value === clothes.headwear));
    const fits = (style: Wardrobe) => travelLook(style) === row &&
        wardrobeFields.every(field => field === "top" || accepts(field, style[field]));
    function dress(style: Wardrobe) {
        for (const field of wardrobeFields) {
            if (!accepts(field, style[field])) style[field] = defaultWardrobe[field];
        }
        style.top = wardrobe.top.indexOf(row.label);
    }
    return miraCut(fits, dress);
}

/** A Nordic top and either texture replace only the two corresponding signature slots. */
export function nordicCut({ top }: typeof nordicLooks[number]) {
    const fits = (style: Wardrobe) => style.top === top && wardrobeFields.every(field =>
        field === "top" || signatureField(field, style[field]) || (field === "hairStyle" && style.hairStyle === blowout));
    function dress(style: Wardrobe) {
        const keepCurls = nordicLook(style) && !style.hairStyle;
        dressSignature(style);
        style.top = top;
        style.hairStyle = keepCurls ? 0 : blowout;
    }
    return { fits, dress };
}

const miraIdx = characters.findIndex(character => character.name === "Mira");
const riverFestival = collectionWardrobe(styleCollections[3], miraIdx);

/** Mira's River Festival (Légère) cut: slate-teal bolero, crimson sash and golden-wave wrap skirt. */
export function fitsFestival(style: Wardrobe) {
    return wardrobeFields.every(field => style[field] === riverFestival[field] ||
        field === "coat" || field === "hair" || field === "skin" || field === "shoeDye");
}

/** Restore Mira's River Festival look without clearing dyes or measurements. */
export function dressFestival(style: Wardrobe) {
    for (const field of wardrobeFields) {
        if (field !== "coat" && field !== "hair" && field !== "skin" && field !== "shoeDye") {
            style[field] = riverFestival[field];
        }
    }
}

const kitIdx = characters.findIndex(character => character.name === "Kit");
const archiveEvening = collectionWardrobe(styleCollections[3], kitIdx);

/** Kit's Archive Evening (Légère) cut: curly bob with pins, tweed waistcoat, bishop sleeves and brogues. */
export function fitsEvening(style: Wardrobe) {
    return wardrobeFields.every(field => style[field] === archiveEvening[field] ||
        field === "coat" || field === "hair" || field === "skin" || field === "shoeDye");
}

/** Restore Kit's Archive Evening look without clearing dyes or measurements. */
export function dressEvening(style: Wardrobe) {
    for (const field of wardrobeFields) {
        if (field !== "coat" && field !== "hair" && field !== "skin" && field !== "shoeDye") {
            style[field] = archiveEvening[field];
        }
    }
}

/** Chic selects the character’s own coat while preserving dyes. */
export function fitsAutumn(characterIndex: number, style: Wardrobe) {
    const chic = collectionWardrobe(styleCollections[0], characterIndex);
    return wardrobeFields.every(field => style[field] === chic[field] ||
        field === "coat" || field === "hair" || field === "skin" || field === "shoeDye");
}

/** Restore the Autumn edit without clearing dyes or measurements. */
export function dressAutumn(characterIndex: number, style: Wardrobe) {
    const chic = collectionWardrobe(styleCollections[0], characterIndex);
    for (const field of wardrobeFields) {
        if (field !== "coat" && field !== "hair" && field !== "skin" && field !== "shoeDye") {
            style[field] = chic[field];
        }
    }
}

/** Optional Blender pieces: the rig binding each follows and, if optional, the wardrobe that shows it. */
export type PieceTable = Readonly<Record<string, { binding: RigMesh["binding"]; wear?: (style: Wardrobe) => boolean }>>;

/** Decode all alternatives once. Wardrobe changes only filter and recolor them. */
export type FittedMesh = RigMesh & {
    panel?: keyof typeof summerPieces | keyof typeof fairePieces | keyof typeof surveyPieces |
        keyof typeof eveningPieces | keyof typeof scoutPieces | keyof typeof orchardPieces |
        keyof typeof keeperPieces | keyof typeof archivistPieces | keyof typeof meiChicPieces |
        keyof typeof trenchPieces | keyof typeof festivalPieces | keyof typeof nordicPieces;
    wear?: (style: Wardrobe) => boolean;
};
/** Match the optional Blender pieces to rig bindings and saved wardrobe slots. */
export const summerPieces = {
    blouse: { binding: "body", wear: () => true },
    collar: { binding: "body", wear: () => true },
    clasp: { binding: "body", wear: () => true },
    stitches: { binding: "skirt", wear: () => true },
    braid: { binding: "body", wear: style => !style.hairStyle },
    waves: { binding: "waves", wear: style => style.hairStyle === hair.hairStyle },
    stocking: { binding: "leg", wear: style => style.footwear !== clothes.footwear },
    shaft: { binding: "leg", wear: style => style.footwear === clothes.footwear },
    hat: { binding: "body", wear: style => style.headwear === clothes.headwear },
    bag: { binding: "bag", wear: style => style.accessory === clothes.accessory || style.bag === 1 },
} satisfies Record<string, { binding: RigMesh["binding"]; wear: (style: Wardrobe) => boolean }>;

/** The hair and cuffs move with their own joints, but keep independent dye masks. */
export const fairePieces = {
    blouse: summerPieces.blouse, clasp: summerPieces.clasp, stitches: summerPieces.stitches,
    sleeves: { binding: "arm" }, studs: { binding: "arm" }, sprigs: { binding: "body" },
    tresses: { binding: "waves" },
    pins: { binding: "body", wear: (style: Wardrobe) => !style.ornament },
} as const;

const straight = (style: Wardrobe) => style.hairStyle === blowout;
const curly = (style: Wardrobe) => !style.hairStyle;

/** Both cuts have fixed roots and moving ends. Never show the two shells together.
 * The outfit's hair clip sits on the sleek crown only. */
export const nordicPieces = {
    smooth: { binding: "body", wear: straight }, tresses: { binding: "waves", wear: straight },
    clip: { binding: "body", wear: straight },
    ringlets: { binding: "body", wear: curly }, waves: { binding: "waves", wear: curly },
    sleeves: fairePieces.sleeves, clasp: fairePieces.clasp,
} as const;

/** Kit’s sleeve buttons follow her arms. The vest and map case stay on the torso. */
const waistcoatPieces = {
    vest: { binding: "body" }, case: { binding: "body" }, sleeves: fairePieces.sleeves,
    studs: fairePieces.studs, clasp: fairePieces.clasp, sprigs: fairePieces.sprigs,
} as const;

/** Only the long cuts have free lengths below the shoulder. The pinned bob follows the head. */
export const surveyPieces = { ...waistcoatPieces, tresses: fairePieces.tresses } as const;
export const eveningPieces = { ...waistcoatPieces, pins: fairePieces.pins } as const;

/** Jun’s wrap tunic, rolled sleeves, belt pouch and brass compass. */
export const scoutPieces = {
    tunic: { binding: "body" }, pouch: { binding: "body" }, sleeves: fairePieces.sleeves,
    clasp: fairePieces.clasp, sprigs: fairePieces.sprigs,
} as const;

/** Ren’s cropped chore jacket, rolled sleeves, brass buttons and lapel pin. */
export const orchardPieces = {
    jacket: { binding: "body" }, sleeves: fairePieces.sleeves,
    clasp: fairePieces.clasp, sprigs: fairePieces.sprigs,
} as const;

/** Rowan’s overalls bib, rolled shirt sleeves, embroidery and tool holster. */
export const keeperPieces = {
    overalls: { binding: "body" }, holster: { binding: "body" }, sleeves: fairePieces.sleeves,
    clasp: fairePieces.clasp, sprigs: fairePieces.sprigs,
} as const;

/** Mei’s Signature archivist waistcoat, blouson sleeves, coral arm ribbon and long hair. */
export const archivistPieces = {
    bodice: { binding: "body" }, ribbon: { binding: "arm" }, sleeves: fairePieces.sleeves,
    studs: fairePieces.studs, clasp: fairePieces.clasp, sprigs: fairePieces.sprigs,
    tresses: fairePieces.tresses, pins: fairePieces.pins,
} as const;

/** Shared belted Autumn trench coat with burgundy scarf and buttons. */
export const trenchPieces = {
    trench: { binding: "coat" }, scarf: { binding: "body" },
    sleeves: fairePieces.sleeves, clasp: { binding: "coat" },
} as const;

/** Kit and Mei wear the trench with free curls or tresses. Only Mei has removable pins. */
export const longHairTrenchPieces = { ...trenchPieces, tresses: fairePieces.tresses } as const;
export const meiChicPieces = { ...longHairTrenchPieces, pins: fairePieces.pins } as const;

/** Mira’s River Festival bolero, 3/4 sleeves, crimson sash, wrap skirt and silk-ribbon waves. */
export const festivalPieces = {
    bolero: { binding: "body" }, sash: { binding: "body" },
    sleeves: fairePieces.sleeves, studs: fairePieces.studs,
    clasp: fairePieces.clasp, sprigs: fairePieces.sprigs,
    waves: { binding: "waves" },
} as const;

/** Head scale of Mira's recipe when hand-placed head positions, such as the earrings, were measured. */
export const REFERENCE_HEAD_SCALE = .596;

/**
 * Move a rest-pose point measured on a REFERENCE_HEAD_SCALE head onto a head of `headScale`.
 * This matches the offline generator's `fit_head`, which scales the head about y = 3.15.
 */
export function headPoint([x, y, z]: Vec3, headScale: number): Vec3 {
    const k = headScale / REFERENCE_HEAD_SCALE;
    return [x * k, 3.15 + (y - 3.15) * k, z * k];
}

/** Fit separate jewelry to the study's earlobes and open collar, in rest-pose coordinates. */
export function studyJewelry(style: Wardrobe, headScale = REFERENCE_HEAD_SCALE): RigMesh[] {
    const pieces: RigMesh[] = [];
    const onHead = (point: Vec3) => headPoint(point, headScale);
    const bead = (color: string, center: Vec3, radii: Vec3) =>
        pieces.push({ ...ellipsoid([color, center, radii], { rings: 6, sides: 10 }), binding: "body" });
    const cord = (color: string, path: Vec3[], radius: number) =>
        pieces.push({ ...thread(color, path, radius), binding: "body" });
    const accessory = fittings.accessory?.[style.accessory];
    const jewel = fittings.earrings?.[style.earrings] ?? accessory;
    if (jewel === "drops" || jewel === "studs") {
        for (const sign of [-1, 1]) {
            const x = sign * .114;
            bead(jewel === "studs" ? "#f4efe6" : "#e3bc68", onHead([x, 2.846, .041]), [.005, .005, .004]);
            if (jewel === "drops") bead("#f4d88c", onHead([x, 2.837, .042]), [.004, .006, .004]);
        }
    }
    const neck = fittings.neckwear?.[style.neckwear] ?? accessory;
    if (neck === "pendant" || neck === "choker") {
        // Follow the collarbone flare in figure.py and close the chain behind the nape.
        const pendant = neck === "pendant";
        const path: Vec3[] = [];
        for (let k = -24; k <= 24; k++) {
            const a = k * Math.PI / 24;
            const front = Math.max(0, Math.cos(a));
            const drop = pendant ? front ** 2 : front * .24;
            const point: Vec3 = [
                Math.sin(a) * (.058 + .014 * drop), 2.686 - .048 * drop, .004 + Math.cos(a) * (.080 + .011 * drop),
            ];
            path.push(point);
            if (!pendant && Math.abs(k) <= 9 && k % 2 === 0) bead("#f4efe6", point, [.0055, .0055, .0055]);
        }
        cord(pendant ? "#79502a" : "#e3bc68", path, .002);
        if (pendant) bead("#edb658", [0, 2.63, .096], [.007, .01, .005]);
    }
    return pieces;
}
