import mira from "../../../../art/characters/mira-study.json";
import miraChic from "../../../../art/characters/mira-chic.json";
import miraFestival from "../../../../art/characters/mira-festival.json";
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
import type { Wardrobe } from "../../../domain/characters";
import type { RigJoints } from "./avatar-rig";
import {
    archivistPieces, dressAutumn, dressEvening, dressFestival, dressMei, dressMira, dressSignature,
    eveningPieces, fairePieces, festivalPieces, fitsAutumn, fitsEvening, fitsFaire, fitsFestival,
    keeperPieces, longHairTrenchPieces, meiChicPieces, miraLook, orchardPieces, scoutPieces, summerPieces, surveyPieces,
    nordicCut, nordicPieces, trenchPieces, wearsSignature, type PieceTable,
} from "./avatar-study";

/** Bound exports also supply the UV detail image. */
export type MeshModule = { default: string | Readonly<Record<string, string>>; detailUrl?: string };

type Pigment = keyof typeof mira.pigments;
/** A Blender recipe from `art/characters/<study>.json`: pigments, joints, sprite and portrait framing. */
export type Recipe = {
    pigments: Record<Pigment, number[]>; joints: RigJoints; shape: { pleat_count: number; head_scale: number };
    sprite: { center: number; zoom: number }; portrait: { center: number; zoom: number };
};

/**
 * One row per fitted Blender look. `outfit` names the pigment that the coat dye recolors, `scalp` the
 * height where fitted hair clips sit (0 keeps the illustrated clip), and `sleeve` the pigment of the
 * sleeved layer that fabric finishes are normalized to. A look applies when `fits` accepts the wardrobe;
 * other wardrobes fall back to the illustrated base.
 */
export const cast = [
    { key: "mira-study", character: "Mira", recipe: mira, outfit: "coat", pieces: {}, scalp: 0, sleeve: undefined,
        fits: (style: Wardrobe) => miraLook(style) === "study", dress: (style: Wardrobe) => dressMira(style, false),
        load: () => import("../../../../art/characters/meshes/mira-study") },
    { key: "mira-promenade", character: "Mira", recipe: mira, outfit: "skirt", pieces: summerPieces, scalp: 0, sleeve: undefined,
        fits: (style: Wardrobe) => miraLook(style) === "promenade", dress: (style: Wardrobe) => dressMira(style, true),
        load: () => import("../../../../art/characters/meshes/mira-promenade") },
    { key: "mira-chic", character: "Mira", recipe: miraChic, outfit: "coat", pieces: trenchPieces, scalp: 2.98, sleeve: "coat",
        fits: (style: Wardrobe) => fitsAutumn(2, style), dress: (style: Wardrobe) => dressAutumn(2, style),
        load: () => import("../../../../art/characters/meshes/mira-chic") },
    { key: "mira-festival", character: "Mira", recipe: miraFestival, outfit: "coat", pieces: festivalPieces, scalp: 2.98, sleeve: "coat",
        fits: fitsFestival, dress: dressFestival,
        load: () => import("../../../../art/characters/meshes/mira-festival") },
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

/** Matching panel names identify bindings, not a figure: different recipes can share the same cut. */
export function piecesFor(keys: readonly string[]): PieceTable | undefined {
    return cast.find(study => {
        const own = Object.keys(study.pieces);
        return own.length === keys.length && own.every(key => keys.includes(key));
    })?.pieces;
}
