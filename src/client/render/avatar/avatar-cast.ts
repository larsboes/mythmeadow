import { sharedFits } from "./avatar-shared";
import mira from "../../../../art/characters/mira-study.json";
import creekside from "../../../../art/characters/mira-creekside.json";
import ferry from "../../../../art/characters/mira-ferry.json";
import wayfarer from "../../../../art/characters/mira-wayfarer.json";
import coast from "../../../../art/characters/jun-coast.json";
import sunday from "../../../../art/characters/ren-sunday.json";
import linen from "../../../../art/characters/rowan-linen.json";
import coastal from "../../../../art/characters/linnea-coastal.json";
import stockholm from "../../../../art/characters/linnea-stockholm.json";
import midsummer from "../../../../art/characters/linnea-midsummer.json";
import breeze from "../../../../art/characters/linnea-breeze.json";
import riviera from "../../../../art/characters/linnea-riviera.json";
import roseGarden from "../../../../art/characters/linnea-rose.json";
import islands from "../../../../art/characters/linnea-islands.json";
import tea from "../../../../art/characters/mei-tea.json";
import pearl from "../../../../art/characters/mei-pearl.json";
import camellia from "../../../../art/characters/mei-camellia.json";
import terrace from "../../../../art/characters/mei-terrace.json";
import sound from "../../../../art/characters/kit-sound.json";
import poppy from "../../../../art/characters/kit-poppy.json";
import inlet from "../../../../art/characters/mira-inlet.json";
import cloud from "../../../../art/characters/mira-cloud.json";
import orchid from "../../../../art/characters/mira-orchid.json";
import { excursions, travelLooks } from "./avatar-travel";
import miraChic from "../../../../art/characters/mira-chic.json";
import miraFestival from "../../../../art/characters/mira-festival.json";
import gallery from "../../../../art/characters/mei-gallery.json";
import harbour from "../../../../art/characters/kit-harbour.json";
import mei from "../../../../art/characters/mei-faire.json";
import meiArchivist from "../../../../art/characters/mei-archivist.json";
import meiChic from "../../../../art/characters/mei-chic.json";
import linneaFjord from "../../../../art/characters/linnea-fjord.json";
import linneaBoulevard from "../../../../art/characters/linnea-boulevard.json";
import linneaTweed from "../../../../art/characters/linnea-tweed.json";
import fjord from "../../../../art/characters/kit-fjord.json";
import boulevard from "../../../../art/characters/kit-boulevard.json";
import rose from "../../../../art/characters/kit-rose.json";
import { nordicLooks } from "./avatar-nordic";
import survey from "../../../../art/characters/kit-survey.json";
import kitChic from "../../../../art/characters/kit-chic.json";
import scout from "../../../../art/characters/jun-scout.json";
import orchard from "../../../../art/characters/ren-orchard.json";
import junChic from "../../../../art/characters/jun-chic.json";
import renChic from "../../../../art/characters/ren-chic.json";
import rowanChic from "../../../../art/characters/rowan-chic.json";
import junRambler from "../../../../art/characters/jun-rambler.json";
import renPromenade from "../../../../art/characters/ren-promenade.json";
import rowanAviator from "../../../../art/characters/rowan-aviator.json";
import ridge from "../../../../art/characters/rowan-ridge.json";
import keeper from "../../../../art/characters/rowan-keeper.json";
import { characters, chooseWardrobeItem, defaultWardrobe, shoeChoice, styleCollections, takesBottomDye, type Wardrobe } from "../../../domain/characters";
import { fitFields } from "../../../domain/tailoring";
import type { RigJoints } from "./avatar-rig";
import {
    accessoryFitting, archivistPieces, collectionCut, dressFestival, dressMei, dressMira, dressSignature,
    eveningPieces, excursion, fairePieces, festivalPieces, fitsFaire, fitsFestival,
    keeperPieces, longHairTrenchPieces, meiChicPieces, miraLook, orchardPieces, scoutPieces, summerPieces, surveyPieces,
    travelCut, nordicCut, nordicPieces, trenchPieces, wearsSignature, type PieceTable,
} from "./avatar-study";

/** One part of a look: a garment of its pattern, or the wearer's own part such as head, hair, arms and bare legs. */
export type LookPart = { slug: string; piece: string; url: string; own?: boolean; hairTrim?: boolean };
/** A fitted look: its part files in order, the paint of its own parts and the UV detail image. See avatar-look-loader.ts. */
export type LookModule = { look: string; parts: readonly LookPart[]; paintUrl: string; detailUrl: string };

type Pigment = keyof typeof mira.pigments;
/** A Blender recipe from `art/characters/<study>.json`: pigments, joints, sprite and portrait framing. */
export type Recipe = {
    pigments: Record<Pigment, number[]>; joints: RigJoints; shape: { eye_spacing: number; eye_width: number; pleat_count: number; head_scale: number; stance: number; open_collar?: boolean; high_collar?: boolean };
    sprite: { center: number; zoom: number }; portrait: { center: number; zoom: number };
};

const autumn = collectionCut("Mira", styleCollections[0]);
const pinned = { tresses: fairePieces.tresses, pins: fairePieces.pins };
const summer = { sleeves: fairePieces.sleeves, clasp: fairePieces.clasp };
const linenSet = { ...summer, blouse: fairePieces.blouse, scarf: trenchPieces.scarf };
const dayDress = { ...linenSet, stitches: fairePieces.stitches };
const wool = { ...summer, tunic: scoutPieces.tunic };
const street = { ...trenchPieces, case: surveyPieces.case };
const tweed = { ...summer, jacket: orchardPieces.jacket, stitches: fairePieces.stitches };
const weekend = { blouse: fairePieces.blouse, sleeves: fairePieces.sleeves, clasp: fairePieces.clasp };
const travel = { hat: summerPieces.hat, clasp: summerPieces.clasp };
const crossbody = { ...travel, blouse: summerPieces.blouse, bag: { binding: "bag" } } as const;
const dress = { bodice: archivistPieces.bodice, stitches: summerPieces.stitches };

/** Each cut owns its wardrobe match, dye reference, clip height and lazy part loader.
 * A wardrobe that no row fits is never drawn: the editor does not offer it and `fittedWardrobe` migrates saves.
 * A zero scalp places the clip from the shared ornament anchor instead of the fitted temple. */
const originals = [
    { key: "mira-study", character: "Mira", recipe: mira, outfit: "coat", pieces: {}, scalp: 0, sleeve: undefined,
        fits: style => miraLook(style) === "study", dress: style => dressMira(style, false),
        load: () => import("../../../../art/characters/parts/looks/mira-study") },
    { key: "mira-promenade", character: "Mira", recipe: mira, outfit: "skirt", pieces: summerPieces, scalp: 0, sleeve: undefined,
        fits: style => miraLook(style) === "promenade", dress: style => dressMira(style, true),
        load: () => import("../../../../art/characters/parts/looks/mira-promenade") },
    { key: "mira-chic", character: "Mira", recipe: miraChic, outfit: "coat",
        pieces: { ...dress, trench: trenchPieces.trench, clasp: trenchPieces.clasp, sleeves: trenchPieces.sleeves }, scalp: 2.98, sleeve: "coat",
        ...autumn,
        load: () => import("../../../../art/characters/parts/looks/mira-chic") },
    { key: "mira-festival", character: "Mira", recipe: miraFestival, outfit: "coat", pieces: festivalPieces, scalp: 2.98, sleeve: "coat",
        fits: fitsFestival, dress: dressFestival,
        load: () => import("../../../../art/characters/parts/looks/mira-festival") },
    { key: travelLooks[0].key, character: "Mira", recipe: creekside, outfit: "coat", scalp: 0, sleeve: "coat",
        pieces: { ...crossbody, sleeves: fairePieces.sleeves }, ...travelCut(travelLooks[0]),
        load: () => import("../../../../art/characters/parts/looks/mira-creekside") },
    { key: travelLooks[1].key, character: "Mira", recipe: ferry, outfit: "coat", scalp: 0, sleeve: undefined,
        pieces: { ...travel, ...dress, waves: festivalPieces.waves }, ...travelCut(travelLooks[1]),
        load: () => import("../../../../art/characters/parts/looks/mira-ferry") },
    { key: travelLooks[2].key, character: "Mira", recipe: wayfarer, outfit: "skirt", scalp: 0, sleeve: "coat",
        pieces: { ...crossbody, stitches: summerPieces.stitches, sleeves: fairePieces.sleeves }, ...travelCut(travelLooks[2]),
        load: () => import("../../../../art/characters/parts/looks/mira-wayfarer") },
    { key: "jun-coast", character: "Jun", recipe: coast, outfit: "coat", pieces: weekend, scalp: 2.96, sleeve: "coat",
        ...excursion(excursions["jun-coast"]), load: () => import("../../../../art/characters/parts/looks/jun-coast") },
    { key: "ren-sunday", character: "Ren", recipe: sunday, outfit: "coat", pieces: weekend, scalp: 2.96, sleeve: "coat",
        ...excursion(excursions["ren-sunday"]), load: () => import("../../../../art/characters/parts/looks/ren-sunday") },
    { key: "rowan-ridge", character: "Rowan", recipe: ridge, outfit: "coat", pieces: orchardPieces, scalp: 2.96, sleeve: "coat",
        ...excursion(excursions["rowan-ridge"]), load: () => import("../../../../art/characters/parts/looks/rowan-ridge") },
    { key: "rowan-linen", character: "Rowan", recipe: linen, outfit: "coat", pieces: weekend, scalp: 2.88, sleeve: "coat",
        ...excursion(excursions["rowan-linen"]), load: () => import("../../../../art/characters/parts/looks/rowan-linen") },
    { key: "mei-gallery", character: "Mei", recipe: gallery, outfit: "skirt", pieces: fairePieces, scalp: 3.002, sleeve: "coat",
        ...excursion(excursions["mei-gallery"]), load: () => import("../../../../art/characters/parts/looks/mei-gallery") },
    { key: "kit-harbour", character: "Kit", recipe: harbour, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { blouse: fairePieces.blouse, sleeves: fairePieces.sleeves, tresses: fairePieces.tresses,
            scarf: trenchPieces.scarf, clasp: fairePieces.clasp },
        ...excursion(excursions["kit-harbour"]), load: () => import("../../../../art/characters/parts/looks/kit-harbour") },
    { key: "mei-archivist", character: "Mei", recipe: meiArchivist, outfit: "coat", pieces: archivistPieces, scalp: 3.002, sleeve: "skirt",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/parts/looks/mei-archivist") },
    { key: "mei-chic", character: "Mei", recipe: meiChic, outfit: "coat", pieces: meiChicPieces, scalp: 3.002, sleeve: "coat",
        ...collectionCut("Mei", styleCollections[0]),
        load: () => import("../../../../art/characters/parts/looks/mei-chic") },
    { key: "mei-faire", character: "Mei", recipe: mei, outfit: "skirt", pieces: fairePieces, scalp: 3.002, sleeve: "coat",
        fits: fitsFaire, dress: dressMei, load: () => import("../../../../art/characters/parts/looks/mei-faire") },
    { key: "kit-survey", character: "Kit", recipe: survey, outfit: "coat", pieces: surveyPieces, scalp: 2.92, sleeve: "skirt",
        fits: style => style.headwear <= 1 && wearsSignature({ ...style, headwear: 0 }),
        dress: dressSignature, load: () => import("../../../../art/characters/parts/looks/kit-survey") },
    { key: "kit-chic", character: "Kit", recipe: kitChic, outfit: "coat", pieces: longHairTrenchPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Kit", styleCollections[0]),
        load: () => import("../../../../art/characters/parts/looks/kit-chic") },
    { key: "kit-evening", character: "Kit", recipe: survey, outfit: "coat", pieces: eveningPieces, scalp: 2.96, sleeve: "skirt",
        ...collectionCut("Kit", styleCollections[3]), load: () => import("../../../../art/characters/parts/looks/kit-evening") },
    { key: "jun-chic", character: "Jun", recipe: junChic, outfit: "coat", pieces: trenchPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Jun", styleCollections[0]), load: () => import("../../../../art/characters/parts/looks/jun-chic") },
    { key: "ren-chic", character: "Ren", recipe: renChic, outfit: "coat", pieces: trenchPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Ren", styleCollections[0]), load: () => import("../../../../art/characters/parts/looks/ren-chic") },
    { key: "rowan-chic", character: "Rowan", recipe: rowanChic, outfit: "coat", pieces: trenchPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Rowan", styleCollections[0]), load: () => import("../../../../art/characters/parts/looks/rowan-chic") },
    { key: "jun-rambler", character: "Jun", recipe: junRambler, outfit: "coat", pieces: scoutPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Jun", styleCollections[3]), load: () => import("../../../../art/characters/parts/looks/jun-rambler") },
    { key: "ren-promenade", character: "Ren", recipe: renPromenade, outfit: "coat", pieces: orchardPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Ren", styleCollections[3]), load: () => import("../../../../art/characters/parts/looks/ren-promenade") },
    { key: "rowan-aviator", character: "Rowan", recipe: rowanAviator, outfit: "coat", pieces: orchardPieces, scalp: 2.96, sleeve: "coat",
        ...collectionCut("Rowan", styleCollections[3]), load: () => import("../../../../art/characters/parts/looks/rowan-aviator") },
    { key: "jun-scout", character: "Jun", recipe: scout, outfit: "coat", pieces: scoutPieces, scalp: 2.96, sleeve: "coat",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/parts/looks/jun-scout") },
    { key: "ren-orchard", character: "Ren", recipe: orchard, outfit: "coat", pieces: orchardPieces, scalp: 2.96, sleeve: "coat",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/parts/looks/ren-orchard") },
    { key: "rowan-keeper", character: "Rowan", recipe: keeper, outfit: "coat", pieces: keeperPieces, scalp: 2.88, sleeve: "coat",
        fits: wearsSignature, dress: dressSignature, load: () => import("../../../../art/characters/parts/looks/rowan-keeper") },
    { key: nordicLooks[0].legacy, character: "Kit", recipe: fjord, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, tunic: scoutPieces.tunic }, ...nordicCut(nordicLooks[0]),
        load: () => import("../../../../art/characters/parts/looks/kit-fjord") },
    { key: nordicLooks[1].legacy, character: "Kit", recipe: boulevard, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, ...trenchPieces, case: surveyPieces.case }, ...nordicCut(nordicLooks[1]),
        load: () => import("../../../../art/characters/parts/looks/kit-boulevard") },
    { key: nordicLooks[2].legacy, character: "Kit", recipe: rose, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, jacket: orchardPieces.jacket, stitches: summerPieces.stitches }, ...nordicCut(nordicLooks[2]),
        load: () => import("../../../../art/characters/parts/looks/kit-rose") },
    { key: "linnea-coastal", character: "Linnea", recipe: coastal, outfit: "skirt", scalp: 2.96, sleeve: "coat",
        pieces: { ...dayDress, ...pinned }, fits: wearsSignature, dress: dressSignature,
        load: () => import("../../../../art/characters/parts/looks/linnea-coastal") },
    { key: "linnea-stockholm", character: "Linnea", recipe: stockholm, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...tweed, ...pinned }, ...collectionCut("Linnea", styleCollections[0]),
        load: () => import("../../../../art/characters/parts/looks/linnea-stockholm") },
    { key: "linnea-midsummer", character: "Linnea", recipe: midsummer, outfit: "skirt", scalp: 2.96, sleeve: "coat",
        pieces: { ...dayDress, ...pinned }, ...collectionCut("Linnea", styleCollections[3]),
        load: () => import("../../../../art/characters/parts/looks/linnea-midsummer") },
    { key: "linnea-breeze", character: "Linnea", recipe: breeze, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...wool, stitches: fairePieces.stitches, ...pinned }, ...excursion(excursions["linnea-breeze"]),
        load: () => import("../../../../art/characters/parts/looks/linnea-breeze") },
    { key: "linnea-riviera", character: "Linnea", recipe: riviera, outfit: "skirt", scalp: 2.96, sleeve: "coat",
        pieces: { ...dayDress, ...pinned }, ...excursion(excursions["linnea-riviera"]),
        load: () => import("../../../../art/characters/parts/looks/linnea-riviera") },
    { key: "linnea-rose", character: "Linnea", recipe: roseGarden, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...summer, jacket: orchardPieces.jacket, ...pinned }, ...excursion(excursions["linnea-rose"]),
        load: () => import("../../../../art/characters/parts/looks/linnea-rose") },
    { key: "linnea-islands", character: "Linnea", recipe: islands, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...linenSet, ...pinned }, ...excursion(excursions["linnea-islands"]),
        load: () => import("../../../../art/characters/parts/looks/linnea-islands") },
    { key: nordicLooks[0].key, character: "Linnea", recipe: linneaFjord, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, ...wool }, ...nordicCut(nordicLooks[0]),
        load: () => import("../../../../art/characters/parts/looks/linnea-fjord") },
    { key: nordicLooks[1].key, character: "Linnea", recipe: linneaBoulevard, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, ...street }, ...nordicCut(nordicLooks[1]),
        load: () => import("../../../../art/characters/parts/looks/linnea-boulevard") },
    { key: nordicLooks[2].key, character: "Linnea", recipe: linneaTweed, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...nordicPieces, ...tweed }, ...nordicCut(nordicLooks[2]),
        load: () => import("../../../../art/characters/parts/looks/linnea-tweed") },
    { key: "mei-tea", character: "Mei", recipe: tea, outfit: "skirt", scalp: 2.96, sleeve: "coat",
        pieces: { ...dayDress, ...pinned }, ...excursion(excursions["mei-tea"]),
        load: () => import("../../../../art/characters/parts/looks/mei-tea") },
    { key: "mei-pearl", character: "Mei", recipe: pearl, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...wool, ...pinned }, ...excursion(excursions["mei-pearl"]),
        load: () => import("../../../../art/characters/parts/looks/mei-pearl") },
    { key: "mei-camellia", character: "Mei", recipe: camellia, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...tweed, ...pinned }, ...excursion(excursions["mei-camellia"]),
        load: () => import("../../../../art/characters/parts/looks/mei-camellia") },
    { key: "mei-terrace", character: "Mei", recipe: terrace, outfit: "coat", scalp: 2.96, sleeve: "coat",
        pieces: { ...linenSet, ...pinned }, ...excursion(excursions["mei-terrace"]),
        load: () => import("../../../../art/characters/parts/looks/mei-terrace") },
    { key: "kit-sound", character: "Kit", recipe: sound, outfit: "skirt", scalp: 2.96, sleeve: "coat",
        pieces: { ...dayDress, tresses: fairePieces.tresses }, ...excursion(excursions["kit-sound"]),
        load: () => import("../../../../art/characters/parts/looks/kit-sound") },
    { key: "kit-poppy", character: "Kit", recipe: poppy, outfit: "skirt", scalp: 2.96, sleeve: "coat",
        pieces: { ...dayDress, tresses: fairePieces.tresses }, ...excursion(excursions["kit-poppy"]),
        load: () => import("../../../../art/characters/parts/looks/kit-poppy") },
    { key: "mira-inlet", character: "Mira", recipe: inlet, outfit: "skirt", scalp: 0, sleeve: "coat",
        pieces: dayDress, ...excursion(excursions["mira-inlet"]),
        load: () => import("../../../../art/characters/parts/looks/mira-inlet") },
    { key: "mira-cloud", character: "Mira", recipe: cloud, outfit: "coat", scalp: 0, sleeve: "coat",
        pieces: wool, ...excursion(excursions["mira-cloud"]),
        load: () => import("../../../../art/characters/parts/looks/mira-cloud") },
    { key: "mira-orchid", character: "Mira", recipe: orchid, outfit: "coat", scalp: 0, sleeve: "coat",
        pieces: tweed, ...excursion(excursions["mira-orchid"]),
        load: () => import("../../../../art/characters/parts/looks/mira-orchid") },
] as const satisfies readonly {
    key: string; character: string; recipe: Recipe; outfit: Pigment; pieces: PieceTable; scalp: number; sleeve?: Pigment;
    fits: (style: Wardrobe) => boolean; dress: (style: Wardrobe) => void; load: () => Promise<LookModule>;
}[];

export const sharedCast = sharedFits(originals);
const fixedBottoms = new Set<string>(["mira-festival", "mira-chic", "mei-chic", "kit-chic",
    "linnea-boulevard", "kit-boulevard", "mira-promenade"]);
/** Face choices are independent of the outfit. Keep automatic jewelry off until selected. */
function personalDetails({ face, eyes, marks, brows, earrings, neckwear, accessory }: Wardrobe) {
    const fitting = accessoryFitting(accessory);
    return { face, eyes, marks, brows, earrings, ...(neckwear >= 2 && { neckwear }),
        ...(fitting && fitting !== "none" && { accessory }) };
}

/** Match the authored slots, but keep explicit hair and shoes across garment changes. */
function withFittings<T extends typeof originals[number] | typeof sharedCast[number]>(row: T) {
    const preset = { ...defaultWardrobe };
    row.dress(preset);
    // Keep sewn-in sashes, the lined trench and Promenade’s stocking/shaft pair intact.
    const separates = !fixedBottoms.has("pattern" in row ? row.pattern : row.key);
    return {
        ...row,
        outfitHair: preset.hairStyle,
        separates, outfitShoes: preset.footwear,
        fits(style: Wardrobe) {
            if (style.top !== preset.top || style.trousers && !takesBottomDye(style.bottom)) return false;
            const shoes = style.independentShoes || shoeChoice(style.footwear);
            const bottom = separates && style.bottom;
            const layer = separates && (style.outerwear || style.outerDye);
            return row.fits({ ...style, face: preset.face, eyes: preset.eyes, marks: preset.marks, brows: preset.brows,
                earrings: preset.earrings, neckwear: style.neckwear >= 2 ? preset.neckwear : style.neckwear,
                accessory: accessoryFitting(style.accessory) ? preset.accessory : style.accessory,
                hairStyle: style.independentHair ? preset.hairStyle : style.hairStyle,
                footwear: shoes || bottom ? preset.footwear : style.footwear,
                bottom: bottom ? preset.bottom : style.bottom, trousers: bottom ? preset.trousers : style.trousers,
                outerwear: layer ? preset.outerwear : style.outerwear, outerDye: layer ? preset.outerDye : style.outerDye });
        },
        dress(style: Wardrobe) {
            const { hairStyle, footwear } = style;
            const details = personalDetails(style);
            style.fabricVariant = 0;
            row.dress(style);
            Object.assign(style, details);
            if (style.independentHair) style.hairStyle = hairStyle;
            if (style.independentShoes || shoeChoice(footwear)) style.footwear = footwear;
        },
    };
}
export const cast = [...originals, ...sharedCast].map(withFittings);
export type Study = typeof cast[number];
export type StudyName = Study["key"];

/** The loader also keeps the retired waistcoat for saved rooms. */
export const offeredCast = cast.filter(row => row.key !== "kit-evening");
const offeredKeys = new Set<string>(offeredCast.map(row => row.key));

const studies = new Map<string, Study>(cast.map(study => [study.key, study]));

/** The fitted look with this signature name, if it is one. */
export function castStudy(name: string): Study | undefined {
    return studies.get(name);
}

/** The fitted look this character wears in this wardrobe, or undefined when no cast row fits it. */
export function fittedLook(character: string, style: Wardrobe): StudyName | undefined {
    return cast.find(study => study.character === character && study.fits(style))?.key;
}

/** The offered fitted look for this wardrobe. The dressing room offers a choice only if the edited draft has one. */
export function offeredLook(character: string, style: Wardrobe): StudyName | undefined {
    const key = fittedLook(character, style);
    return key && offeredKeys.has(key) ? key : undefined;
}

/** Choices that a migrated wardrobe keeps from the old one. None of them selects a garment. */
const personalFields = ["skin", "hair", "eyes", "facePreset", ...fitFields] as const;

/** Migrate a loaded or received wardrobe that no cast row fits to the signature look, keeping `personalFields`
 * if the signature accepts them. A fitted wardrobe passes unchanged, so the renderer never meets an unfitted mix. */
export function fittedWardrobe(appearance: number, style: Wardrobe): Wardrobe {
    const character = characters[appearance]?.name;
    if (!character || fittedLook(character, style)) return style;
    const signature = signatureWardrobe(appearance);
    const kept: Wardrobe = { ...signature, ...Object.fromEntries(personalFields.map(field => [field, style[field]])) };
    return fittedLook(character, kept) ? kept : signature;
}

/** The first salon card restores this outfit’s authored hair, not a generic zero-valued cut. */
export function chooseHairstyle(appearance: number, style: Wardrobe, index: number) {
    chooseWardrobeItem(style, "hairStyle", index);
    const character = characters[appearance]!.name;
    if (index) return;
    const key = fittedLook(character, { ...style, independentHair: 1 });
    if (key) style.hairStyle = castStudy(key)!.outfitHair;
}

/** Fresh choices only. Never reinterpret the zero-filled slots of a saved outfit. */
export function signatureWardrobe(appearance: number): Wardrobe {
    const style = { ...defaultWardrobe };
    const character = characters[appearance]?.name;
    if (character === "Mira") castStudy("mira-wayfarer")!.dress(style);
    return style;
}

/** Only for a missing profile. Explicit character links and valid saves take precedence. */
export function freshLook() {
    const appearance = characters.findIndex(row => row.name === "Mira");
    return { appearance, style: signatureWardrobe(appearance) };
}

/** Matching panel names identify bindings, not a figure: different recipes can share the same cut. */
export function piecesFor(keys: readonly string[]): PieceTable | undefined {
    return cast.find(study => {
        const own = Object.keys(study.pieces);
        return own.length === keys.length && own.every(key => keys.includes(key));
    })?.pieces;
}
