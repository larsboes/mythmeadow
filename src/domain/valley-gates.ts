import type { Tile } from "./map";
import { regions } from "./regions";
import type { GateKey } from "./terrain/ground";

type GateInfo = { readonly name: string; readonly ability: string; readonly obstruction: string };

/** Shared names and requirements for the walking hint and valley-map legend. */
export const gateInfo: Readonly<Record<GateKey, GateInfo>> = {
    briar: { name: "Briar gap", ability: "Bramblefox", obstruction: "A briar tangle blocks the way." },
    reed: { name: "Reed ford", ability: "Reedwake form", obstruction: "The ford is too deep to wade." },
    ember: { name: "Frost drift", ability: "Cindernewt", obstruction: "An icy drift seals the ledge." },
    light: { name: "Mist passage", ability: "Glowmoth", obstruction: "Thick twilight mist hides the glade." },
    wake: { name: "Buoy channel", ability: "Dewfin or Tidefin", obstruction: "The open sea is too deep to swim." },
};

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
