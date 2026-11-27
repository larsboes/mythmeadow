import type { Tile } from "./map";

/** One parcel for walls, collision, and the corresponding Retro roof. */
export type WillowParcel = {
    tile: Tile;
    size: Tile;
    face: "court-x" | "court-z";
    door: Tile;
};

export const willowParcels = {
    tailor: { tile: [3, 2], size: [2, 2], face: "court-z", door: [4, 4] },
    salon: { tile: [1, 7], size: [2, 2], face: "court-x", door: [3, 7] },
    bistro: { tile: [1, 3], size: [2, 2], face: "court-x", door: [3, 4] },
    atelier: { tile: [3, 9], size: [2, 2], face: "court-x", door: [5, 9] },
    cottage: { tile: [24, 11], size: [2, 2], face: "court-x", door: [26, 12] },
} as const satisfies Record<string, WillowParcel>;

export const marketSquare = [4, 6] as const;
export const courtApproach = [5, 6] as const;
export const nightStalls = [[5, 5], [5, 7]] as const;
export const nightKeepers = [[4, 5], [5, 8]] as const;
export const gardenWalls = [[2, 5], [2, 9]] as const;

/** Worn cobbles follow this outline from the main lane to the doors, before narrowing at the apron. */
export const courtOutline: readonly Tile[] = [
    [2.92, 4.20], [3.80, 4.18], [4.42, 3.95], [4.81, 4.38], [5.05, 4.89], [5.47, 5.69], [6.16, 6.01], [6.34, 6.29],
    [6.17, 6.79], [5.59, 6.96], [5.45, 7.65], [5.74, 8.39], [5.66, 9.28], [5.32, 9.72],
    [5.11, 9.54], [5.08, 8.75], [3.50, 8.53], [2.94, 8.05],
    [2.82, 7.28], [3.04, 6.47], [2.94, 5.72], [3.04, 5.00],
];

/** Paved tiles in the court, including the retained lane alongside it. */
export function isWillowCourt(x: number, z: number) {
    return (z === 4 && x >= 3 && x <= 4) || (z >= 5 && z <= 8 && x >= 3 && x <= 5) ||
        (x === courtApproach[0] && z === 9);
}

const parcels: readonly WillowParcel[] = Object.values(willowParcels);
const furnishings = [...nightStalls, ...gardenWalls];

/** Fixed footprints only: a market flag must never change collision under a player. */
export function isWillowParcel(x: number, z: number) {
    return parcels.some(({ tile: [left, top], size: [width, depth] }) =>
        x >= left && x < left + width && z >= top && z < top + depth) ||
        furnishings.some(([tx, tz]) => x === tx && z === tz);
}