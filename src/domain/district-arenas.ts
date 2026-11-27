import { Zone, type Tile } from "./map";

/** Arena mode 0 is a wild encounter, 1 is generic sparring, and 2–4 are venue rules. */
export type DistrictArena = {
    mode: number;
    zone: number;
    tile: Tile;
    name: string;
    opponent: number;
    rule: "breather" | "signal" | "bramble";
    description: string;
    pavilion?: true;
};

const venues: readonly DistrictArena[] = [
    { mode: 2, zone: Zone.Willowbank, tile: [13, 7], name: "Reed Ring", opponent: 3, rule: "breather",
        description: "Let the creek set the pace. Bracing restores up to 3 stamina before the rival replies." },
    { mode: 3, zone: Zone.LanternReach, tile: [9, 6], name: "Lantern Steps", opponent: 1, rule: "signal",
        description: "Watch the signal. This rival lunges every other turn instead of every third." },
    { mode: 4, zone: Zone.Mistwood, tile: [9, 5], name: "Moss Court", opponent: 4, rule: "bramble", pavilion: true,
        description: "Bramble cover rewards clever moves. Tactics gain 2 power before affinity is applied." },
];

/** The authored venue in a district, for maps and rendering. */
export const districtArena = (zone: number) => venues.find((venue) => zone === venue.zone);

/** Recover the venue from replicated battle state, not a moving avatar. */
export const venueForMode = (mode: number) => venues.find((venue) => venue.mode === mode);

/** Venue bouts can only start from the ring or one tile beside it. */
export function nearbyArena({ zone, x, z }: { zone: number; x: number; z: number }) {
    const venue = districtArena(zone);
    return venue && Math.abs(x - venue.tile[0]) + Math.abs(z - venue.tile[1]) <= 1 ? venue : undefined;
}