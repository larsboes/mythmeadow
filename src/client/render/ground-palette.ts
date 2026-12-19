import { Ground, type GroundKind } from "../../domain/terrain/ground";

/** One flat tone per ground kind, shared by the valley map and the 3D world materials. */
export const groundPalette: Readonly<Record<GroundKind, string>> = {
    [Ground.Grass]: "#6f9c58",
    [Ground.Path]: "#c9b382",
    [Ground.Water]: "#468996",
    [Ground.Wake]: "#517d96",
    [Ground.Bridge]: "#a07850",
    [Ground.Deck]: "#a07850",
    [Ground.Sand]: "#e2cf9c",
    [Ground.Thicket]: "#2f5a3a",
    [Ground.Rock]: "#808479",
    [Ground.Stairs]: "#b9b39e",
    [Ground.Briar]: "#5b5236",
    [Ground.Ford]: "#6aa3a8",
    [Ground.Frost]: "#b9d6e2",
    [Ground.Mist]: "#7c8fa3",
};
