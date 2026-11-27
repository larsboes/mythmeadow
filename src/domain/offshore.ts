import { species } from "./progression";
import { SALTMARROW_JETTY } from "./regions/coast";
import { regions } from "./regions";
import { Ground } from "./terrain/ground";
import type { ValleyPosition } from "./valley-map";
import { Zone } from "./zone";

/** Dewfin and Tidefin are the base and evolved forms of the same owned species. */
export const dewfinIndex = species.findIndex(({ key }) => key === "dewfin");

/** The authored channel is traversed as water only on these tiles, not on adjacent sea. */
export function onCompanionWater({ zone, x, z }: ValleyPosition) {
    return regions[zone]?.terrain.kind(Math.floor(x), Math.floor(z)) === Ground.Wake;
}

/** Offshore trips checkpoint at the mainland dock so a reconnect never strands a player. */
export function offshoreCheckpoint(position: ValleyPosition): ValleyPosition {
    if (position.zone !== Zone.Shellbank && !onCompanionWater(position)) return position;
    const [x, z] = SALTMARROW_JETTY;
    return { zone: Zone.Coast, x, z };
}
