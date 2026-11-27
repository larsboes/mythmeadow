/**
 * Ground kinds for authored district maps. One character in a terrain row is one tile.
 * Traits, not kinds, drive movement and art, so a new kind is one table row.
 */
export const Ground = {
    Grass: 0, Path: 1, Water: 2, Bridge: 3, Deck: 4, Sand: 5, Thicket: 6, Rock: 7, Stairs: 8, Briar: 9, Ford: 10,
    Frost: 11, Mist: 12, Wake: 13,
} as const;
export type GroundKind = typeof Ground[keyof typeof Ground];

export type GroundTraits = {
    /** A player may stand here, subject to the level rule. */
    readonly walk: boolean;
    /** Water lies under this tile: shorelines, fishing, and reeds. */
    readonly water: boolean;
    /** A worn route: the scenery generator keeps trees and props off it and its neighbors. */
    readonly route: boolean;
    /** Planks are painted here: bridges over water and boardwalks over land or cliffs. */
    readonly deck: boolean;
    /** The scenery generator may place trees, hills, and glade props here. */
    readonly open: boolean;
    /** A player may cross this otherwise blocked tile once they hold this ability. */
    readonly gate?: GateKey;
};

/** Abilities that open gated ground. Each one is derived from existing progress, not a save field. */
export type GateKey = "reed" | "briar" | "ember" | "light" | "wake";

const traits = (walk: boolean, water: boolean, route: boolean, deck: boolean, open: boolean, gate?: GateKey): GroundTraits =>
    ({ walk, water, route, deck, open, gate });

export const groundTraits: Readonly<Record<GroundKind, GroundTraits>> = {
    [Ground.Grass]: traits(true, false, false, false, true),
    [Ground.Path]: traits(true, false, true, false, false),
    [Ground.Water]: traits(false, true, false, false, false),
    [Ground.Bridge]: traits(true, true, true, true, false),
    [Ground.Deck]: traits(true, false, true, true, false),
    [Ground.Sand]: traits(true, false, false, false, false),
    [Ground.Thicket]: traits(false, false, false, false, false),
    [Ground.Rock]: traits(false, false, false, false, false),
    [Ground.Stairs]: traits(true, false, true, false, false),
    [Ground.Briar]: traits(false, false, false, false, false, "briar"),
    [Ground.Ford]: traits(false, true, false, false, false, "reed"),
    [Ground.Frost]: traits(false, false, false, false, false, "ember"),
    [Ground.Mist]: traits(false, false, false, false, false, "light"),
    [Ground.Wake]: traits(false, true, false, false, false, "wake"),
};

/** The legend for authored terrain rows. */
export const groundLegend: Readonly<Record<string, GroundKind>> = {
    ".": Ground.Grass,
    "=": Ground.Path,
    "~": Ground.Water,
    "b": Ground.Bridge,
    "+": Ground.Deck,
    "s": Ground.Sand,
    "#": Ground.Thicket,
    "^": Ground.Rock,
    "/": Ground.Stairs,
    "%": Ground.Briar,
    "r": Ground.Ford,
    "*": Ground.Frost,
    "m": Ground.Mist,
    "o": Ground.Wake,
};
