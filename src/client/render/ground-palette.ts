import { Ground, type GroundKind } from "../../domain/terrain/ground";

/** Two checker tones per ground kind, shared by Retro mode and the valley map. */
export const groundPalette: Readonly<Record<GroundKind, readonly [string, string]>> = {
    [Ground.Grass]: ["#6f9c58", "#77a560"],
    [Ground.Path]: ["#c9b382", "#c9b382"],
    [Ground.Water]: ["#468996", "#5197a4"],
    [Ground.Wake]: ["#517d96", "#6199ac"],
    [Ground.Bridge]: ["#a07850", "#a87f56"],
    [Ground.Deck]: ["#a07850", "#a87f56"],
    [Ground.Sand]: ["#e2cf9c", "#dccb96"],
    [Ground.Thicket]: ["#2f5a3a", "#356240"],
    [Ground.Rock]: ["#808479", "#888c80"],
    [Ground.Stairs]: ["#b9b39e", "#b9b39e"],
    [Ground.Briar]: ["#5b5236", "#625a3b"],
    [Ground.Ford]: ["#6aa3a8", "#74abaf"],
    [Ground.Frost]: ["#b9d6e2", "#cbe3ec"],
    [Ground.Mist]: ["#7c8fa3", "#899db0"],
};
