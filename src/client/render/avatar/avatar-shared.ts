import { nordicLooks } from "./avatar-nordic";
import { wardrobe } from "../../../domain/characters";
import type { LookModule, Recipe } from "./avatar-cast";
import { excursion, fairePieces, summerPieces, type PieceTable } from "./avatar-study";
import { borrowed, excursions, travelLooks } from "./avatar-travel";

/** The look whose recipe gives each character's body, face and hair in a shared look. */
export const wearers = {
    Mira: "mira-inlet", Kit: "kit-poppy", Mei: "mei-tea", Linnea: "linnea-coastal",
    Jun: "jun-scout", Ren: "ren-orchard", Rowan: "rowan-aviator",
} as const;
// One donor per cut. A wearer’s own version takes precedence over a transfer.
const patterns = {
    ...borrowed,
    "linnea-fjord": nordicLooks[0],
    "linnea-boulevard": nordicLooks[1],
    "linnea-tweed": nordicLooks[2],
    "jun-coast": excursions["jun-coast"],
    "ren-sunday": excursions["ren-sunday"],
    "rowan-linen": excursions["rowan-linen"],
    "rowan-ridge": excursions["rowan-ridge"],
    "mira-wayfarer": travelLooks[2],
    "mira-creekside": travelLooks[0],
    "mira-ferry": travelLooks[1],
    "kit-poppy": excursions["kit-poppy"],
    "kit-harbour": excursions["kit-harbour"],
    "mei-camellia": excursions["mei-camellia"],
    "mei-gallery": excursions["mei-gallery"],
    "mei-pearl": excursions["mei-pearl"],
    "mira-cloud": excursions["mira-cloud"],
    "mira-orchid": excursions["mira-orchid"],
    "linnea-islands": excursions["linnea-islands"],
    "linnea-breeze": excursions["linnea-breeze"],
    "linnea-rose": excursions["linnea-rose"],
    "linnea-riviera": excursions["linnea-riviera"],
} as const;

type Pattern = keyof typeof patterns;
type Wearer = keyof typeof wearers;
type SharedKey = `${Lowercase<Wearer>}-in-${Pattern}`;
type Source = {
    key: string; character: string; recipe: Recipe; pieces: PieceTable; scalp: number;
    outfit: keyof Recipe["pigments"]; sleeve?: keyof Recipe["pigments"];
};

// The same coat over straight trousers, the same linen set and the shoulder knit.
const equivalents: Partial<Record<Pattern, readonly Wearer[]>> = {
    "linnea-fjord": ["Kit"], "linnea-boulevard": ["Kit"], "linnea-tweed": ["Kit"],
    "mei-chic": ["Kit", "Jun", "Ren", "Rowan"],
    "linnea-islands": ["Mei"],
    "linnea-coastal": ["Mira", "Mei", "Kit"],
};
const personal = new Set(["smooth", "clip", "pins", "hat", "ringlets", "tresses", "waves", "braid", "shaft", "stocking"]);

/** Blender receives exactly this recipe. The wearer supplies the body and face, never the donor's rig. */
function combine(body: Recipe, fabric: Recipe): Recipe {
    const { skin, iris, hair } = body.pigments;
    const { pleat_count, open_collar, high_collar } = fabric.shape;
    return {
        ...body, pigments: { ...fabric.pigments, skin, iris, hair },
        shape: { ...body.shape, pleat_count, open_collar: !!open_collar, high_collar: !!high_collar },
    };
}

/** A top identifies the pattern. Appearance identifies which fitted export to load. */
export function sharedFits(originals: readonly Source[]) {
    const source = (key: string) => originals.find(row => row.key === key)!;
    return (Object.keys(wearers) as Wearer[]).flatMap(character => {
        const wearer = source(wearers[character]);
        const hair = Object.entries(wearer.pieces).filter(([name]) => personal.has(name));
        return (Object.keys(patterns) as Pattern[]).filter(pattern =>
            source(pattern).character !== character && !equivalents[pattern]?.includes(character)
        ).map(pattern => {
            const donor = source(pattern);
            const key = `${character.toLowerCase()}-in-${pattern}` as SharedKey;
            const cut = patterns[pattern];
            const top = "top" in cut ? cut.top : wardrobe.top.indexOf(cut.label);
            const label = wardrobe.top[top]!;
            // The Promenade bag is an optional accessory. A sewn-in travel bag stays with its dress.
            const garments = Object.entries(donor.pieces).filter(([name, part]) =>
                !personal.has(name) && part !== summerPieces.bag);
            const pieces = Object.fromEntries([...garments, ...hair]);
            if (pattern === "mira-study") Object.assign(pieces, { blouse: fairePieces.blouse, sleeves: fairePieces.sleeves });
            const { fits, dress } = excursion({ label });
            return {
                key, character, pattern, label, top, recipe: combine(wearer.recipe, donor.recipe),
                pieces, scalp: wearer.scalp, outfit: donor.outfit, sleeve: donor.sleeve,
                fits, dress,
                load: (): Promise<LookModule> => import(`../../../../art/characters/parts/looks/${key}.ts`),
            };
        });
    });
}
