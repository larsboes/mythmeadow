import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { biomeOf } from "./biomes";
import { linearColor, type Rgba } from "./color";

/**
 * Two tones per ground kind for the 3D ground. Noise mixes them in soft patches. They are deeper and
 * more varied than the flat map palette in `ground-palette.ts`, to sit beside the Storybook art.
 */
const groundHex: Readonly<Record<GroundKind, readonly [string, string]>> = {
    [Ground.Grass]: ["#668f4d", "#8dab5c"],
    [Ground.Path]: ["#cdb48c", "#e0cca4"],
    [Ground.Water]: ["#3f8394", "#4f96a3"],
    [Ground.Wake]: ["#517d96", "#6199ac"],
    [Ground.Bridge]: ["#8f6a45", "#a07850"],
    [Ground.Deck]: ["#8f6a45", "#a07850"],
    [Ground.Sand]: ["#d9c38c", "#e6d6a6"],
    [Ground.Thicket]: ["#4f7044", "#667f4c"],
    [Ground.Rock]: ["#7b7f75", "#93968a"],
    [Ground.Stairs]: ["#b1a88f", "#c2bba4"],
    [Ground.Briar]: ["#57583a", "#6c6a43"],
    [Ground.Ford]: ["#6aa3a8", "#74abaf"],
    [Ground.Frost]: ["#b9d6e2", "#d6eaf1"],
    [Ground.Mist]: ["#76899d", "#8fa3b5"],
};

type Tones = readonly [Rgba, Rgba];
const linearTones = ([a, b]: readonly [string, string]): Tones => [linearColor(a), linearColor(b)];

const valleyTones = Object.fromEntries(Object.entries(groundHex).map(([kind, pair]) => [kind, linearTones(pair)])) as unknown as Readonly<Record<GroundKind, Tones>>;
const biomeTones = new Map<string, Tones>();

/** The two tones of a ground kind. A district's biome may replace the valley's tones. */
export function groundTones(kind: GroundKind, zone?: number): Tones {
    const own = biomeOf(zone).ground?.[kind];
    if (!own) return valleyTones[kind];
    const key = `${zone}:${kind}`;
    let tones = biomeTones.get(key);
    if (!tones) biomeTones.set(key, tones = linearTones(own));
    return tones;
}

/** Water over a deep bed and water at a bank. The water plane blends them per corner. */
export const waterTones = { deep: linearColor("#216b83"), shallow: linearColor("#74c5bd") } as const;
