import { legendaryVenues } from "./legendary";
import { Zone, type Tile } from "./map";
import type { Affinity } from "./species";
import type { ValleyWeather } from "./valley-events";

/** Arena modes 0 and 1 are wild encounters and sparring; authored venues have stable IDs. */
type OrdinaryArena = {
    mode: number;
    zone: number;
    tile: Tile;
    name: string;
    opponent: number;
    rule: "breather" | "signal" | "bramble" | "weather";
    description: string;
    pavilion?: true;
};

export type DistrictArena = OrdinaryArena | ((typeof legendaryVenues)[number] & { pavilion?: never });

const venues: readonly DistrictArena[] = [
    { mode: 2, zone: Zone.Willowbank, tile: [13, 7], name: "Reed Ring", opponent: 3, rule: "breather",
        description: "Let the creek set the pace. Bracing restores up to 3 stamina before the rival replies." },
    { mode: 3, zone: Zone.LanternReach, tile: [9, 6], name: "Lantern Steps", opponent: 1, rule: "signal",
        description: "Watch the signal. This rival lunges every other turn instead of every third." },
    { mode: 4, zone: Zone.Mistwood, tile: [9, 5], name: "Moss Court", opponent: 4, rule: "bramble", pavilion: true,
        description: "Bramble cover rewards clever moves. Tactics gain 2 power before affinity is applied." },
    ...legendaryVenues,
    { mode: 8, zone: Zone.HighlandPines, tile: [19, 6], name: "Cloudwatch Tarn", opponent: 1, rule: "weather",
        description: "The sky picks a side. Rain lends Water +2 power and dampens Ember by 2; petals favor Meadow, clear skies favor Light." },
];

/** Cloudwatch Tarn: power added to a partner's damaging moves under the valley's current weather. */
export const weatherEdges: Readonly<Record<ValleyWeather, Partial<Record<Affinity, number>>>> = {
    rain: { Water: 2, Ember: -2 },
    petals: { Meadow: 2 },
    clear: { Light: 2 },
};

/** The authored venue in a district, for maps and rendering. */
export const districtArena = (zone: number) => venues.find((venue) => zone === venue.zone);

/** Recover the venue from replicated battle state, not a moving avatar. */
export const venueForMode = (mode: number) => venues.find((venue) => venue.mode === mode);

/** Venue bouts can only start from the ring or one tile beside it. */
export function nearbyArena({ zone, x, z }: { zone: number; x: number; z: number }) {
    const venue = districtArena(zone);
    return venue && Math.abs(x - venue.tile[0]) + Math.abs(z - venue.tile[1]) <= 1 ? venue : undefined;
}