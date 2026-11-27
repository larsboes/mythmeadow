import type { Tile } from "../map";
import { Ground } from "./ground";
import type { TerrainGrid } from "./grid";

/**
 * Facts derived from an authored grid before any scenery is placed, so falls and rocks appear where
 * the terrain explains them rather than at hand-picked coordinates.
 */

const sides = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

/** Water pouring over a drop: the top tile, the step it falls toward, and the levels it drops. */
export type Fall = { readonly tile: Tile; readonly toward: Tile; readonly drop: number };

/** Every water tile with a lower neighbor inside the district. */
export function findFalls(terrain: TerrainGrid): Fall[] {
    const falls: Fall[] = [];
    for (let z = 0; z < terrain.size; z++) for (let x = 0; x < terrain.size; x++) {
        if (terrain.kind(x, z) !== Ground.Water) continue;
        for (const [dx, dz] of sides) {
            if (!terrain.inside(x + dx, z + dz)) continue;
            const drop = terrain.level(x, z) - terrain.level(x + dx, z + dz);
            if (drop > 0) falls.push({ tile: [x, z], toward: [dx, dz], drop });
        }
    }
    return falls;
}

/** Ground that should carry loose stone: beside crags, at the foot of a cliff, or on a stream bank. */
export function isRocky(terrain: TerrainGrid, x: number, z: number) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const kind = terrain.kind(x + dx, z + dz);
        if (kind === Ground.Rock || (kind === Ground.Water && (!dx || !dz))) return true;
        if (terrain.inside(x + dx, z + dz) && terrain.level(x + dx, z + dz) > terrain.level(x, z)) return true;
    }
    return false;
}

/** Ground within `reach` tiles of a kind, such as thicket edges or shorelines. */
export function isNear(terrain: TerrainGrid, x: number, z: number, kind: number, reach = 1) {
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
        if ((dx || dz) && terrain.kind(x + dx, z + dz) === kind) return true;
    }
    return false;
}

/**
 * Binary cellular-automaton clumps: seeded noise, then smoothing steps where a cell survives with
 * four or more live neighbors and is born with five or more. Gives organic patches for ground cover
 * at a fraction of the cost of layered noise.
 */
export function clumps(size: number, seed: number, density = .48, steps = 3): Uint8Array {
    let cells = new Uint8Array(size * size);
    let state = seed >>> 0;
    for (let i = 0; i < cells.length; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        cells[i] = state / 0x100000000 < density ? 1 : 0;
    }
    for (let step = 0; step < steps; step++) {
        const next = new Uint8Array(cells.length);
        for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
            let live = 0;
            for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, nz = z + dz;
                if ((dx || dz) && nx >= 0 && nz >= 0 && nx < size && nz < size) live += cells[nx + nz * size]!;
            }
            const alive = cells[x + z * size]!;
            next[x + z * size] = live >= 5 || (alive && live >= 4) ? 1 : 0;
        }
        cells = next;
    }
    return cells;
}
