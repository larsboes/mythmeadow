import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { linearColor, type Rgba } from "./color";

/**
 * Two tones per ground kind for the 3D ground. Noise mixes them in soft patches. They are deeper and
 * more varied than the flat map palette in `ground-palette.ts`, to sit beside the Storybook art.
 */
const groundHex: Readonly<Record<GroundKind, readonly [string, string]>> = {
    [Ground.Grass]: ["#52854a", "#73a058"],
    [Ground.Path]: ["#c2a273", "#d3b98a"],
    [Ground.Water]: ["#3f8394", "#4f96a3"],
    [Ground.Wake]: ["#517d96", "#6199ac"],
    [Ground.Bridge]: ["#8f6a45", "#a07850"],
    [Ground.Deck]: ["#8f6a45", "#a07850"],
    [Ground.Sand]: ["#d9c38c", "#e6d6a6"],
    [Ground.Thicket]: ["#33603c", "#467547"],
    [Ground.Rock]: ["#7b7f75", "#93968a"],
    [Ground.Stairs]: ["#b1a88f", "#c2bba4"],
    [Ground.Briar]: ["#57583a", "#6c6a43"],
    [Ground.Ford]: ["#6aa3a8", "#74abaf"],
    [Ground.Frost]: ["#b9d6e2", "#d6eaf1"],
    [Ground.Mist]: ["#76899d", "#8fa3b5"],
};

export const groundTones = Object.fromEntries(Object.entries(groundHex).map(([kind, [a, b]]) =>
    [kind, [linearColor(a), linearColor(b)]])) as unknown as Readonly<Record<GroundKind, readonly [Rgba, Rgba]>>;

/** Water over a deep bed and water at a bank. The water plane blends them per corner. */
export const waterTones = { deep: linearColor("#2a7088"), shallow: linearColor("#58a3ab") } as const;
