import { wardrobe } from "../../../domain/characters";
import type { MeshModule, Recipe } from "./avatar-cast";
import { excursion, fairePieces, summerPieces, type PieceTable } from "./avatar-study";
import { borrowed, excursions, miraCut, travelLooks } from "./avatar-travel";

const wearers = { Mira: "mira-inlet", Kit: "kit-poppy", Mei: "mei-tea", Linnea: "linnea-coastal" } as const;
// Each woman already has her own shoulder-knit dress. The two trouser trenches
// and two linen sets also share a pattern. Never duplicate a cut for a recolor.
const patterns = {
    ...borrowed,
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
type Woman = keyof typeof wearers;
type SharedKey = `${Lowercase<Woman>}-in-${Pattern}`;
type Source = {
    key: string; character: string; recipe: Recipe; pieces: PieceTable; scalp: number;
    outfit: keyof Recipe["pigments"]; sleeve?: keyof Recipe["pigments"];
};

const equivalents: Partial<Record<Pattern, string>> = { "mei-chic": "Kit", "linnea-islands": "Mei" };
const personal = new Set(["pins", "hat", "ringlets", "tresses", "waves", "braid", "shaft", "stocking"]);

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
    return (Object.keys(wearers) as Woman[]).flatMap(character => {
        const wearer = source(wearers[character]);
        const hair = Object.entries(wearer.pieces).filter(([name]) => personal.has(name));
        return (Object.keys(patterns) as Pattern[]).filter(pattern =>
            source(pattern).character !== character && equivalents[pattern] !== character
        ).map(pattern => {
            const donor = source(pattern);
            const key = `${character.toLowerCase()}-in-${pattern}` as SharedKey;
            const label = patterns[pattern].label;
            const top = wardrobe.top.indexOf(label);
            // The Promenade bag is an optional accessory. A sewn-in travel bag stays with its dress.
            const garments = Object.entries(donor.pieces).filter(([name, part]) =>
                !personal.has(name) && part !== summerPieces.bag);
            const pieces = Object.fromEntries([...garments, ...hair]);
            if (pattern === "mira-study") Object.assign(pieces, { blouse: fairePieces.blouse, sleeves: fairePieces.sleeves });
            const { fits, dress } = excursion(patterns[pattern]);
            return {
                key, character, pattern, label, top, recipe: combine(wearer.recipe, donor.recipe),
                pieces, scalp: wearer.scalp, outfit: donor.outfit, sleeve: donor.sleeve,
                ...character === "Mira" ? miraCut(fits, dress) : { fits, dress },
                load: (): Promise<MeshModule> => import(`../../../../art/characters/meshes/${key}.ts`),
            };
        });
    });
}
