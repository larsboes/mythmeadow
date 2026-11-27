import { Ground, groundTraits } from "./ground";
import type { TerrainGrid } from "./grid";

export interface TileBitmask {
    readonly size: number;
    readonly words: Uint32Array;
}

/** Build a compact Uint32Array bitmask for a square tile grid using a predicate. */
export function createTileBitmask(size: number, predicate: (x: number, z: number) => boolean): TileBitmask {
    const total = size * size;
    const words = new Uint32Array(Math.ceil(total / 32));
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            if (!predicate(x, z)) continue;
            const idx = z * size + x;
            words[idx >>> 5]! |= 1 << (idx & 31);
        }
    }
    return { size, words };
}

/** O(1) bit check for whether (x, z) is set in the mask. */
export function hasBit(mask: TileBitmask, x: number, z: number): boolean {
    if (x < 0 || z < 0 || x >= mask.size || z >= mask.size) return false;
    const idx = z * mask.size + x;
    return ((mask.words[idx >>> 5]! >>> (idx & 31)) & 1) === 1;
}

/** 4-bit cardinal neighbor mask (N=1, E=2, S=4, W=8) for autotiling roads and shorelines. */
export function cardinalMask(mask: TileBitmask, x: number, z: number): number {
    let bits = 0;
    if (hasBit(mask, x, z - 1)) bits |= 1;
    if (hasBit(mask, x + 1, z)) bits |= 2;
    if (hasBit(mask, x, z + 1)) bits |= 4;
    if (hasBit(mask, x - 1, z)) bits |= 8;
    return bits;
}

/** Precompute fast bitmasks for a district's terrain grid. */
export function buildDistrictMasks(terrain: TerrainGrid) {
    return {
        road: createTileBitmask(terrain.size, (x, z) => {
            const k = terrain.kind(x, z);
            return k === Ground.Path || k === Ground.Bridge;
        }),
        water: createTileBitmask(terrain.size, (x, z) => terrain.kind(x, z) === Ground.Water),
        walkable: createTileBitmask(terrain.size, (x, z) => groundTraits[terrain.kind(x, z)!].walk),
    };
}
