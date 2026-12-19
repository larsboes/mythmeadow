import type { Tile } from "./map";
import { dewfinIndex } from "./offshore";
import { regions } from "./regions";
import { species } from "./species";
import type { ValleyAccess, ValleyPosition } from "./valley-map";
import { Zone } from "./zone";
import type { GateKey } from "./terrain/ground";

function companion(key: string) {
    const speciesIndex = species.findIndex((entry) => entry.key === key);
    const creature = species[speciesIndex];
    if (!creature) throw new Error(`Unknown gate companion: ${key}`);
    return { speciesIndex, ability: creature.name };
}

/** Movement, trail signs, walking hints and the map share the same gate requirements. */
export const gateInfo = {
    briar: { name: "Briar gap", ...companion("bramblefox"), obstruction: "A briar tangle blocks the way." },
    reed: { name: "Reed ford", ability: "Reedwake form", obstruction: "The ford is too deep to wade." },
    ember: { name: "Frost drift", ...companion("cindernewt"), obstruction: "An icy drift seals the ledge." },
    light: { name: "Mist passage", ...companion("glowmoth"), obstruction: "Thick twilight mist hides the glade." },
    wake: { name: "Buoy channel", speciesIndex: dewfinIndex, ability: "Dewfin or Tidefin", obstruction: "The open sea is too deep to swim." },
} as const satisfies Record<GateKey, { name: string; ability: string; obstruction: string; speciesIndex?: number }>;

/** The post stands beside the south path, before the crossing into the destination district. */
export const trailhead = { zone: Zone.CloverHollow, tile: [15, 31], destination: Zone.BriarwoodVale, gate: "briar" } as const;

const readingRange = 4;

/** Only the reader's roster determines passage. A friend's active creature cannot open this gate for them. */
export function trailheadHint({ zone, x, z }: ValleyPosition, access: ValleyAccess) {
    const { tile, destination, gate } = trailhead;
    if (zone !== trailhead.zone || Math.hypot(x - tile[0], z - tile[1]) > readingRange) return "";
    const { name, ability } = gateInfo[gate];
    return `${regions[destination]!.name} · ${ability} opens the ${name.toLowerCase()}. ${access[gate] ? "You have one." : "You don’t have one."}`;
}

/** The message shown when walking into a gate without its ability. */
export function gateHint(key: GateKey) {
    const { ability, obstruction } = gateInfo[key];
    return `${obstruction} Requires ${ability}.`;
}

type GateTile = { readonly key: GateKey; readonly tile: Tile };

/** Map markers follow authored gates. Mark the dock end of a continuous water channel. */
export const districtGateTiles: readonly (readonly GateTile[])[] = regions.map(({ terrain, size }) => {
    const gates: GateTile[] = [];
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        const key = terrain.gate(x, z);
        if (!key) continue;
        if (key === "wake" && ![[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dz]) =>
            terrain.is(x + dx!, z + dz!, "deck"))) continue;
        gates.push({ key, tile: [x, z] });
    }
    return gates;
});
