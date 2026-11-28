import type { Tile } from "./map";
import { species } from "./species";
import type { GateKey } from "./terrain/ground";
import { Zone } from "./zone";

/** A depleted stamina bar advances one phase. Attack is added to arena reply damage. */
type Phase = { readonly name: string; readonly stamina: number; readonly attack: number; readonly chargeEvery: number };

type LegendaryVenue = {
    readonly mode: number; readonly key: string; readonly zone: number; readonly tile: Tile;
    readonly name: string; readonly description: string; readonly gate: GateKey; readonly recommendedLevel: number;
    readonly phases: readonly [Phase, Phase] | readonly [Phase, Phase, Phase];
};

/** Append only: the position in this table is the bit index in both personal progress masks. */
const venues: readonly LegendaryVenue[] = [
    { mode: 5, key: "graftcairn", zone: Zone.BriarwoodVale, tile: [21, 4], name: "Graft Circle",
        description: "Beyond the briar screen, a living cairn tests whoever cuts a path to it.",
        gate: "briar", recommendedLevel: 6, phases: [
            { name: "Rootbound", stamina: 27, attack: 0, chargeEvery: 3 },
            { name: "Crown Unfastened", stamina: 35, attack: 2, chargeEvery: 2 },
        ] },
    { mode: 6, key: "rimefulcrum", zone: Zone.FrostpeakPass, tile: [20, 2], name: "Rime Shelf",
        description: "Beyond the frozen cleft, a hanging stone balances on threads of heat.",
        gate: "ember", recommendedLevel: 7, phases: [
            { name: "Frozen Bearings", stamina: 24, attack: 0, chargeEvery: 4 },
            { name: "Counterweight", stamina: 24, attack: 1, chargeEvery: 3 },
            { name: "White-Hot Pivot", stamina: 29, attack: 2, chargeEvery: 2 },
        ] },
    { mode: 7, key: "tidequorum", zone: Zone.Shellbank, tile: [4, 7], name: "Sounding Ring",
        description: "Past the buoy channel, a colony of tide cups answers in unison.",
        gate: "wake", recommendedLevel: 6, phases: [
            { name: "Slack Chorus", stamina: 32, attack: 0, chargeEvery: 4 },
            { name: "Spring Chorus", stamina: 41, attack: 2, chargeEvery: 2 },
        ] },
];

/** Legendary opponents have no wild spawn or evolved form. */
export const legendaryVenues = venues.map((venue, index) => ({
    ...venue,
    opponent: species.findIndex(({ key }) => key === venue.key),
    bit: 1 << index,
    rule: "legendary" as const,
}));

/** Legendary species cannot enter ordinary sparring or breed. */
export const isLegendarySpecies = (id: number) => legendaryVenues.some(({ opponent }) => opponent === id);

/** Seat-local wins and claims; both masks use the append-only venue ordering. */
export type LegendaryProgress = { readonly defeated: number; readonly caught: number };
export const emptyLegendaryProgress: LegendaryProgress = { defeated: 0, caught: 0 };
export const legendaryBits = legendaryVenues.reduce((mask, { bit }) => mask | bit, 0);

/** Check whether a first victory has an unclaimed catch. Capacity and position are separate. */
export const canClaimLegendary = ({ defeated, caught }: LegendaryProgress, bit: number) =>
    Boolean((defeated & bit) && !(caught & bit));
