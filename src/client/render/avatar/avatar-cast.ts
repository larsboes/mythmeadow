import mira from "../../../../art/characters/mira-study.json";
import creekside from "../../../../art/characters/mira-creekside.json";
import ferry from "../../../../art/characters/mira-ferry.json";
import wayfarer from "../../../../art/characters/mira-wayfarer.json";
import coast from "../../../../art/characters/jun-coast.json";
import sunday from "../../../../art/characters/ren-sunday.json";
import linen from "../../../../art/characters/rowan-linen.json";
import { excursions, miraCut, travelLooks } from "./avatar-travel";
import miraChic from "../../../../art/characters/mira-chic.json";
import miraFestival from "../../../../art/characters/mira-festival.json";
import gallery from "../../../../art/characters/mei-gallery.json";
import harbour from "../../../../art/characters/kit-harbour.json";
import mei from "../../../../art/characters/mei-faire.json";
import meiArchivist from "../../../../art/characters/mei-archivist.json";
import meiChic from "../../../../art/characters/mei-chic.json";
import fjord from "../../../../art/characters/kit-fjord.json";
import boulevard from "../../../../art/characters/kit-boulevard.json";
import rose from "../../../../art/characters/kit-rose.json";
import { nordicLooks } from "./avatar-nordic";
import survey from "../../../../art/characters/kit-survey.json";
import kitChic from "../../../../art/characters/kit-chic.json";
import kitEvening from "../../../../art/characters/kit-evening.json";
import scout from "../../../../art/characters/jun-scout.json";
import orchard from "../../../../art/characters/ren-orchard.json";
import keeper from "../../../../art/characters/rowan-keeper.json";
import { characters, defaultWardrobe, wardrobe, type Wardrobe } from "../../../domain/characters";
import type { RigJoints } from "./avatar-rig";
import {
    archivistPieces, dressAutumn, dressEvening, dressFestival, dressMei, dressMira, dressSignature,
    eveningPieces, fairePieces, festivalPieces, fitsAutumn, fitsEvening, fitsFaire, fitsFestival,
    keeperPieces, longHairTrenchPieces, meiChicPieces, miraLook, orchardPieces, scoutPieces, summerPieces, surveyPieces,
    travelCut, nordicCut, nordicPieces, trenchPieces, wearsSignature, type PieceTable,
} from "./avatar-study";

/** Bound exports also supply the UV detail image. */
export type MeshModule = { default: string | Readonly<Record<string, string>>; detailUrl?: string };

type Pigment = keyof typeof mira.pigments;
/** A Blender recipe from `art/characters/<study>.json`: pigments, joints, sprite and portrait framing. */
export type Recipe = {
    pigments: Record<Pigment, number[]>; joints: RigJoints; shape: { pleat_count: number; head_scale: number };
    sprite: { center: number; zoom: number }; portrait: { center: number; zoom: number };
};

function excursion({ label }: typeof excursions[number]) {
    const top = wardrobe.top.indexOf(label);
    return {
        fits: (style: Wardrobe) => style.top === top && wearsSignature({ ...style, top: 0 }),
        dress(style: Wardrobe) {
            dressSignature(style);
            style.top = top;
        },
    };
}

const weekend = { blouse: fairePieces.blouse, sleeves: fairePieces.sleeves, clasp: fairePieces.clasp };
const travel = { hat: summerPieces.hat, clasp: summerPieces.clasp };
const crossbody = { ...travel, blouse: summerPieces.blouse, bag: { binding: "bag" } } as const;
const dress = { bodice: archivistPieces.bodice, stitches: summerPieces.stitches };

/** Each cut owns its wardrobe match, dye reference, clip height and lazy mesh loader.
 * Unsupported combinations use the illustrated base. A zero scalp keeps illustrated clips. */
export const cast = [
    { key: "mira-study", character: "Mira", recipe: mira, outfit: "coat", pieces: {}, scalp: 0, sleeve: undefined,
        ...miraCut(style => miraLook(style) === "study", style => dressMira(style, false)),
        load: () => import("../../../../art/characters/meshes/mira-study") },
    { key: "mira-promenade", character: "Mira", recipe: mira, outfit: "skirt", pieces: summerPieces, scalp: 0, sleeve: undefined,
        ...miraCut(style => miraLook(style) === "promenade", style => dressMira(style, true)),
        load: () => import("../../../../art/characters/meshes/mira-promenade") },
    { key: "mira-chic", character: "Mira", recipe: miraChic, outfit: "coat",
        pieces: { ...dress, trench: trenchPieces.trench, clasp: trenchPieces.clasp, sleeves: trenchPieces.sleeves }, scalp: 2.98, sleeve: "coat",
        ...miraCut(style => fitsAutumn(2, style), style => dressAutumn(2, style)),
        load: () => import("../../../../art/characters/meshes/mira-chic") },
    { key: "mira-festival", character: "Mira", recipe: miraFestival, outfit: "coat", pieces: festivalPieces, scalp: 2.98, sleeve: "coat",
        ...miraCut(fitsFestival, dressFestival),
        load: () => import("../../../../art/characters/meshes/mira-festival") },
    { key: travelLooks[0].key, character: "Mira", recipe: creekside, outfit: "coat", scalp: 0, sleeve: "coat",
        pieces: { ...crossbody, sleeves: fairePieces.sleeves }, ...travelCut(travelLooks[0]),
        load: () => import("../../../../art/characters/meshes/mira-creekside") },
    { key: travelLooks[1].key, character: "Mira", recipe: ferry, outfit: "coat", scalp: 0, sleeve: undefined,
        pieces: { ...travel, ...dress, waves: festivalPieces.waves }, ...travelCut(travelLooks[1]),
        load: () => import("../../../../art/characters/meshes/mira-ferry") },
    { key: travelLooks[2].key, character: "Mira", recipe: wayfarer, outfit: "skirt", scalp: 0, sleeve: "coat",
        pieces: { ...crossbody, stitches: summerPieces.stitches, sleeves: fairePieces.sleeves }, ...travelCut(travelLooks[2]),
        load: () => import("../../../../art/characters/meshes/mira-wayfarer") },
    { key: "jun-coast", character: "Jun", recipe: coast, outfit: "coat", pieces: weekend, scalp: 2.96, sleeve: "coat",
        ...excursion(excursions[2]), load: () => import("../../../../art/characters/meshes/jun-coast") },
    { key: "ren-sunday", character: "Ren", recipe: sunday, outfit: "coat", pieces: weekend, scalp: 2.96, sleeve: "coat",
        ...excursion(excursions[3]), load: () => import("../../../../art/characters/meshes/ren-sunday") },
    { key: "rowan-linen", character: "Rowan", recipe: linen, outfit: "coat", pieces: weekend, scalp: 2.88, sleeve: "coat",
        ...excursion(excursions[4]), load: () => import("../../../../art/characters/meshes/rowan-linen") },
    { key: "mei-gallery", character: "Mei", recipe: gallery, outfit: "skirt", pieces: fairePieces, scalp: 3.002, sleeve: "coat",
        ...excursion(excursions[0]), load: () => import("../../../../art/characters/meshes/mei-gallery") },
    { key: "kit-harbour", character: "Kit", recipe: harbour, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { blouse: fairePieces.blouse, sleeves: fairePieces.sleeves, tresses: fairePieces.tresses,
            scarf: trenchPieces.scarf, clasp: fairePieces.clasp },
        ...excursion(excursions[1]), load: () => import("../../../../art/characters/meshes/kit-harbour") },
    { key: "mei-archivist", character: "Mei", recipe: meiArchivist, outfit: "coat", pieces: archivistPieces, scalp: 3.002, sleeve: "skirt",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/meshes/mei-archivist") },
    { key: "mei-chic", character: "Mei", recipe: meiChic, outfit: "coat", pieces: meiChicPieces, scalp: 3.002, sleeve: "coat",
        fits: (style: Wardrobe) => fitsAutumn(5, style), dress: (style: Wardrobe) => dressAutumn(5, style),
        load: () => import("../../../../art/characters/meshes/mei-chic") },
    { key: "mei-faire", character: "Mei", recipe: mei, outfit: "skirt", pieces: fairePieces, scalp: 3.002, sleeve: "coat",
        fits: fitsFaire, dress: dressMei, load: () => import("../../../../art/characters/meshes/mei-faire") },
    { key: "kit-survey", character: "Kit", recipe: survey, outfit: "coat", pieces: surveyPieces, scalp: 2.92, sleeve: "skirt",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/meshes/kit-survey") },
    { key: "kit-chic", character: "Kit", recipe: kitChic, outfit: "coat", pieces: longHairTrenchPieces, scalp: 2.96, sleeve: "coat",
        fits: (style: Wardrobe) => fitsAutumn(3, style), dress: (style: Wardrobe) => dressAutumn(3, style),
        load: () => import("../../../../art/characters/meshes/kit-chic") },
    { key: "kit-evening", character: "Kit", recipe: kitEvening, outfit: "coat", pieces: eveningPieces, scalp: 2.96, sleeve: "skirt",
        fits: fitsEvening, dress: dressEvening, load: () => import("../../../../art/characters/meshes/kit-evening") },
    { key: "jun-scout", character: "Jun", recipe: scout, outfit: "coat", pieces: scoutPieces, scalp: 2.96, sleeve: "coat",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/meshes/jun-scout") },
    { key: "ren-orchard", character: "Ren", recipe: orchard, outfit: "coat", pieces: orchardPieces, scalp: 2.96, sleeve: "coat",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/meshes/ren-orchard") },
    { key: "rowan-keeper", character: "Rowan", recipe: keeper, outfit: "coat", pieces: keeperPieces, scalp: 2.88, sleeve: "coat",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/meshes/rowan-keeper") },
    { key: nordicLooks[0].key, character: "Kit", recipe: fjord, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, tunic: scoutPieces.tunic }, ...nordicCut(nordicLooks[0]),
        load: () => import("../../../../art/characters/meshes/kit-fjord") },
    { key: nordicLooks[1].key, character: "Kit", recipe: boulevard, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, ...trenchPieces, case: surveyPieces.case }, ...nordicCut(nordicLooks[1]),
        load: () => import("../../../../art/characters/meshes/kit-boulevard") },
    { key: nordicLooks[2].key, character: "Kit", recipe: rose, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, jacket: orchardPieces.jacket, stitches: summerPieces.stitches }, ...nordicCut(nordicLooks[2]),
        load: () => import("../../../../art/characters/meshes/kit-rose") },
] as const satisfies readonly {
    key: string; character: string; recipe: Recipe; outfit: Pigment; pieces: PieceTable; scalp: number; sleeve?: Pigment;
    fits: (style: Wardrobe) => boolean; dress: (style: Wardrobe) => void; load: () => Promise<MeshModule>;
}[];

const flag = import.meta.env.VITE_AVATAR_STUDY;
/**
 * Every build draws the fitted cast. `VITE_AVATAR_STUDY=off` draws only the illustrated cast, and a lowercase
 * character name (`mira`, `kit`) keeps only that character's fitted looks, for reviews and comparisons.
 */
export function castEnabled(character: string) {
    return !flag || flag === "cast" || flag === character.toLowerCase();
}

export type Study = typeof cast[number];
export type StudyName = Study["key"];

const studies = new Map<string, Study>(cast.map(study => [study.key, study]));

/** The fitted look with this signature name, if it is one. */
export function castStudy(name: string): Study | undefined {
    return studies.get(name);
}

/** The fitted look this character wears in this wardrobe, whether or not the build enables it. */
export function fittedLook(character: string, style: Wardrobe): StudyName | undefined {
    return cast.find(study => study.character === character && study.fits(style))?.key;
}

/** Fresh choices only. Never reinterpret the zero-filled slots of a saved outfit. */
export function signatureWardrobe(appearance: number): Wardrobe {
    const style = { ...defaultWardrobe };
    const character = characters[appearance]?.name;
    if (character === "Mira" && castEnabled(character)) castStudy("mira-wayfarer")!.dress(style);
    return style;
}

/** Matching panel names identify bindings, not a figure: different recipes can share the same cut. */
export function piecesFor(keys: readonly string[]): PieceTable | undefined {
    return cast.find(study => {
        const own = Object.keys(study.pieces);
        return own.length === keys.length && own.every(key => keys.includes(key));
    })?.pieces;
}
