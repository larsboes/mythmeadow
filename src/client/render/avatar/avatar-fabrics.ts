import { fabricVariants, outfitBottom, shoeChoice, type Wardrobe } from "../../../domain/characters";
import { mapVec3s, vec3At, type Vec3 } from "../mesh";
import { castStudy, type Study, type StudyName } from "./avatar-cast";
import { lower } from "./avatar-bottom";
import type { FittedMesh } from "./avatar-study";

// These cuts share construction. Never transfer a donor's head, stance, shoes or rig.
const families = {
    coastal: ["linnea-coastal", "mira-inlet", "kit-sound", "mei-tea"],
    linen: ["linnea-islands", "mei-terrace"],
    trench: ["mei-chic", "kit-chic", "jun-chic", "ren-chic", "rowan-chic"],
} as const satisfies Record<string, readonly StudyName[]>;

/** One card per cut, with the original colors first. Shared rows use the donor's cut. */
export function fabricChoices(study: Study) {
    const pattern = "pattern" in study ? study.pattern : study.key;
    const group = Object.values(families).find(keys => keys.some(key => key === pattern));
    return group?.map(key => ({
        study: castStudy(key)!, index: key === pattern ? 0 : fabricVariants.indexOf(key),
    }));
}

/** Rebase the dyed garment panels, not the skin, hardware or UV detail. Explicit dyes win. */
export function fabricKit(study: Study, parts: FittedMesh[], style: Wardrobe) {
    if (!style.fabricVariant) return parts;
    const target = fabricChoices(study)?.find(choice => choice.index === style.fabricVariant)?.study;
    if (!target) return parts;
    const from = study.recipe.pigments;
    const to = target.recipe.pigments;
    const belongs = (group: readonly string[]) => group.includes(target.key);
    const coastal = belongs(families.coastal);
    const trench = belongs(families.trench);
    const gains = (field: keyof typeof from) => to[field].map((value, i) => value / from[field][i]!);
    const knit = gains("coat");
    // Match the turned cuff to the palette's leather, even with a different pair of shoes.
    const facing = to.boots.map((value, i) => value / from.coat[i]!);
    const ivory = gains("skirt");
    // The collar, folded cuffs and dark knit share panels. Separate them by the recipe's two tones.
    const light = (color: readonly number[]) => color[0]! + 2 * color[1]! + color[2]!;
    const midtone = (light(from.coat) + light(from.skirt)) / (2 * 255);
    // A bottom from another outfit keeps its own cloth.
    const borrowed = outfitBottom(style.bottom);
    return parts.map(part => {
        const { binding, panel, vertexColors, paintMasks } = part;
        if (!vertexColors || !paintMasks || borrowed && lower.has(binding)) return part;
        const cloth = panel === "blouse" || panel === "sleeves" || panel === "trench";
        const edge = panel === "scarf" || panel === "stitches";
        const boot = trench && binding === "boot" && !style.shoeDye && !shoeChoice(style.footwear);
        const legs = trench && binding === "leg";
        const waist = coastal && binding === "body" && !panel;
        if (!cloth && !edge && !boot && !legs && !waist && binding !== "skirt") return part;
        const panelGain = boot ? gains("boots") : legs ? gains("trousers") : edge ? ivory : knit;
        const colors = mapVec3s(vertexColors, (r, g, b, i): Vec3 => {
            const source: Vec3 = [r, g, b];
            const [dye, hair, skin] = vec3At(paintMasks, i);
            if (hair || skin || (waist && !dye) || (dye && style.coat)) return source;
            const cuff = trench && panel === "sleeves" && part.vertices[3 * i + 1]! < 1.845;
            const mixed = panel === "scarf" || panel === "sleeves";
            const dark = panel === "blouse" || (mixed && light(source) < midtone);
            const ratio = cuff ? facing : coastal ? (dark ? knit : ivory) : panelGain;
            const channel = (k: number) => Math.min(1, source[k]! * ratio[k]!);
            return [channel(0), channel(1), channel(2)];
        });
        return { ...part, vertexColors: colors };
    });
}
