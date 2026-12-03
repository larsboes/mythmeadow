import type { Tile } from "./map";
import { Zone } from "./zone";

export type CompanionPerk = {
    readonly name: string;
    readonly note: string;
    /** Extra seeds from each wild plant. */
    readonly seeds?: number;
    /** Extra wood from each tree. */
    readonly wood?: number;
    /** Extra catch each time you fish. */
    readonly fish?: number;
    /** Extra items from each Dew Orb or satchel. */
    readonly pickups?: number;
    /** Wood saved when crafting a charm. */
    readonly craftDiscount?: number;
    /** Bonus rank XP from each Dew Orb or satchel. */
    readonly pickupXp?: number;
};

export type Affinity = "Meadow" | "Light" | "Ember" | "Water" | "Dusk";

type Species = {
    readonly name: string;
    readonly evolved?: string;
    readonly key: string;
    readonly signature: "restore" | "guard" | "power";
    readonly move: string;
    readonly tactic: string;
    readonly rank: number;
    readonly affinity: Affinity;
    readonly technique: string;
    readonly tacticNote: string;
    readonly perk?: CompanionPerk;
} & ({ readonly zone: (typeof Zone)[keyof typeof Zone]; readonly tile: Tile } | { readonly zone?: never; readonly tile?: never });

/** Species IDs are saved by index. Append new species; never reorder or remove entries. */
export const species: readonly [Species, ...Species[]] = [
    { name: "Mosskip", evolved: "Mossguard", key: "mosskip", signature: "restore", move: "Moss Hop", tactic: "Spore Mist", rank: 1, affinity: "Meadow",
        technique: "Strike and restore 3 stamina.", tacticNote: "Soak/daze rival (-2 attack).", zone: Zone.Willowbank, tile: [5, 2] as Tile,
        perk: { name: "Sprout Sense", note: "+1 seed from wild plants", seeds: 1 } satisfies CompanionPerk },
    { name: "Glowmoth", evolved: "Solmoth", key: "glowmoth", signature: "guard", move: "Lantern Flash", tactic: "Dazzle Dust", rank: 2, affinity: "Light",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Daze rival (halves lunges).", zone: Zone.LanternReach, tile: [6, 3] as Tile,
        perk: { name: "Lantern Eyes", note: "Charms cost 1 less wood", craftDiscount: 1 } satisfies CompanionPerk },
    { name: "Cindernewt", evolved: "Blazenewt", key: "cindernewt", signature: "power", move: "Cinder Skim", tactic: "Ember Coat", rank: 3, affinity: "Ember",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Burn (3 dmg/turn).", zone: Zone.LanternReach, tile: [14, 11] as Tile,
        perk: { name: "Ember Axe", note: "+1 wood from trees", wood: 1 } satisfies CompanionPerk },
    { name: "Dewfin", evolved: "Tidefin", key: "dewfin", signature: "restore", move: "Creek Surge", tactic: "River Veil", rank: 1, affinity: "Water",
        technique: "Strike and restore 3 stamina.", tacticNote: "Inflict Soak (-2 attack).", zone: Zone.Willowbank, tile: [10, 9] as Tile,
        perk: { name: "Creek Luck", note: "Extra catch when fishing", fish: 1 } satisfies CompanionPerk },
    { name: "Bramblefox", evolved: "Thornfox", key: "bramblefox", signature: "power", move: "Briar Dash", tactic: "Thorn Snare", rank: 3, affinity: "Meadow",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Soak (-2 attack).", zone: Zone.Mistwood, tile: [4, 4] as Tile,
        perk: { name: "Bramble Nose", note: "+1 item from Dew Orbs", pickups: 1 } satisfies CompanionPerk },
    { name: "Starowl", evolved: "Astralowl", key: "starowl", signature: "guard", move: "Moonbeam", tactic: "Night Shade", rank: 4, affinity: "Dusk",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Daze rival (halves lunges).", zone: Zone.Mistwood, tile: [11, 10] as Tile,
        perk: { name: "Night Scout", note: "+10 rank XP from Dew Orbs", pickupXp: 10 } satisfies CompanionPerk },
    // Hybrids have one of their parents' affinities and no wild spawn.
    { name: "Siltwhorl", evolved: "Fenvolute", key: "siltwhorl", signature: "restore", move: "Ripple Siphon", tactic: "Silt Curtain", rank: 2, affinity: "Water",
        technique: "Strike and restore 3 stamina.", tacticNote: "Inflict Soak (-2 attack)." },
    { name: "Vesperloom", evolved: "Vespervault", key: "vesperloom", signature: "guard", move: "Halo Shuttle", tactic: "Parallax Shroud", rank: 4, affinity: "Dusk",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Daze rival (halves lunges)." },
    { name: "Kilntruffle", evolved: "Hearthbole", key: "kilntruffle", signature: "power", move: "Searroot Slam", tactic: "Banked Spore", rank: 3, affinity: "Ember",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Burn (3 dmg/turn)." },
    { name: "Kettleskate", evolved: "Geyserfoil", key: "kettleskate", signature: "power", move: "Pumice Wake", tactic: "Condensate Coil", rank: 3, affinity: "Water",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Soak (-2 attack)." },
    { name: "Graftcairn", key: "graftcairn", signature: "restore", move: "Sapstone Stitch", tactic: "Cambium Cinch", rank: 5, affinity: "Meadow",
        technique: "Strike and restore 3 stamina.", tacticNote: "Inflict Soak (-2 attack)." },
    { name: "Rimefulcrum", key: "rimefulcrum", signature: "power", move: "Faultline Temper", tactic: "Bearing Cinders", rank: 6, affinity: "Ember",
        technique: "Strike for 3 extra damage.", tacticNote: "Inflict Burn (3 dmg/turn)." },
    { name: "Tidequorum", key: "tidequorum", signature: "guard", move: "Sounding Accord", tactic: "Siphon Quorum", rank: 5, affinity: "Water",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Inflict Soak (-2 attack)." },
    { name: "Cobblecoil", key: "cobblecoil", signature: "guard", move: "Stacked Guard", tactic: "Grit Screen", rank: 2, affinity: "Meadow",
        technique: "Strike and blunt the rival’s reply.", tacticNote: "Soak/daze rival (-2 attack).", zone: Zone.CloverHollow, tile: [20, 11] },
    { name: "Bellstilt", key: "bellstilt", signature: "restore", move: "Clear Chime", tactic: "Reed Spray", rank: 2, affinity: "Water",
        technique: "Strike and restore 3 stamina.", tacticNote: "Inflict Soak (-2 attack).", zone: Zone.LanternReach, tile: [10, 12] },
];

/** Only species with a valley spawn can join through a wild encounter. */
export function isWildSpecies(id: number) {
    return species[id]?.tile !== undefined;
}
