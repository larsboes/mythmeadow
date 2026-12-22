import type { Tile } from "./map";

export type TreeSpec = readonly [x: number, z: number, size: number];
export type GladeFeature = {
    kind: "pond" | "boulder" | "log" | "wildflowers" | "hill" | "fern" | "stump";
    tile: Tile;
    variant: number;
};

type MeadowConfig = {
    seed: number;
    size: number;
    arrival: Tile;
    targets: readonly Tile[];
    isPath: (x: number, z: number) => boolean;
    isWater: (x: number, z: number) => boolean;
    isBlocked?: (x: number, z: number) => boolean;
    /** Ground that may hold scenery. Defaults to every tile that is not path, water, or blocked. */
    isOpen?: (x: number, z: number) => boolean;
    /** Whether a walker may step between two adjacent passable tiles, e.g. the terrace climbing rule. */
    canStep?: (fromX: number, fromZ: number, toX: number, toZ: number) => boolean;
    /** Ground where stone belongs. When given, hills and boulders appear only there. */
    isRocky?: (x: number, z: number) => boolean;
    reserved: readonly Tile[];
    treeTarget: number;
    bushTarget?: number;
    featureTarget?: number;
    hillTarget?: number;
    minTreeSpacing?: number;
};

function nextRandom(state: { value: number }) {
    state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
    return state.value / 0x100000000;
}

function hash2d(seed: number, x: number, z: number) {
    let h = seed ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(z, 0xc2b2ae35);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

/** Smooth 2D value noise in [0, 1] used to form wooded groves, ridges, and open sunlit glades. */
function meadowNoise(seed: number, x: number, z: number) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2d(seed, ix, iz);
    const b = hash2d(seed, ix + 1, iz);
    const c = hash2d(seed, ix, iz + 1);
    const d = hash2d(seed, ix + 1, iz + 1);
    return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz;
}

const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** Each tile's legal steps before scenery, as one bit per direction. Reachability runs after every placement. */
function openSteps(
    size: number,
    passable: (x: number, z: number) => boolean,
    canStep: (fromX: number, fromZ: number, toX: number, toZ: number) => boolean,
) {
    const ground = Uint8Array.from({ length: size * size }, (_, i) => Number(passable(i % size, Math.floor(i / size))));
    return Uint8Array.from(ground, (_, i) => {
        const x = i % size, z = Math.floor(i / size);
        return directions.reduce((steps, [dx, dz], bit) => {
            const nx = x + dx, nz = z + dz;
            const open = nx >= 0 && nz >= 0 && nx < size && nz < size && ground[nx + nz * size] && canStep(x, z, nx, nz);
            return open ? steps | 1 << bit : steps;
        }, 0);
    });
}

function allTargetsReachable(
    size: number,
    arrival: Tile,
    targets: readonly Tile[],
    steps: Uint8Array,
    occupied: ReadonlySet<number>,
) {
    const visited = new Uint8Array(size * size);
    // Occupied tiles start as visited, so the walk never enters them.
    for (const key of occupied) visited[key] = 2;
    const queue: number[] = [arrival[0] + arrival[1] * size];
    visited[queue[0]!] = 1;
    for (let head = 0; head < queue.length; head++) {
        const idx = queue[head]!;
        for (let bit = 0; bit < directions.length; bit++) {
            if (!(steps[idx]! & 1 << bit)) continue;
            const next = idx + directions[bit]![0] + directions[bit]![1] * size;
            if (visited[next]) continue;
            visited[next] = 1;
            queue.push(next);
        }
    }
    return targets.every(([tx, tz]) =>
        tx >= 0 && tz >= 0 && tx < size && tz < size && visited[tx + tz * size] === 1);
}

/**
 * Generate deterministic, connectivity-safe groves, rocky hills, glades, and nature props.
 * Reserves paths, water, story/shop anchors, and a clearance buffer before placing obstacles.
 */
export function generateMeadowFoliage(config: MeadowConfig): {
    trees: TreeSpec[];
    bushes: Tile[];
    features: GladeFeature[];
    solidFeatures: readonly Tile[];
} {
    const {
        seed, size, arrival, targets, isPath, isWater, isBlocked, isOpen, canStep = () => true, isRocky,
        reserved, treeTarget, bushTarget = 0, featureTarget = 10, hillTarget = 4, minTreeSpacing = 2.45,
    } = config;
    const rng = { value: seed >>> 0 };
    const protectedTiles = new Set<number>();
    for (const [rx, rz] of reserved) {
        protectedTiles.add(Math.floor(rx) + Math.floor(rz) * size);
    }

    const candidates: { x: number; z: number; score: number; glade: number; ridge: number }[] = [];
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            const key = x + z * size;
            if (protectedTiles.has(key) || isPath(x, z) || isWater(x, z) || isBlocked?.(x, z)) continue;
            if (isOpen && !isOpen(x, z)) continue;
            // Keep a 1-tile breathing room around paths and signs so canopies/hills don't clip labels.
            const nearPath = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dz]) => isPath(x + dx, z + dz));
            if (nearPath) continue;
            const grove = meadowNoise(seed ^ 0x517cc1b7, x * .24, z * .24);
            const edge = Math.min(x, z, size - 1 - x, size - 1 - z) <= 1 ? .22 : 0;
            const glade = meadowNoise(seed ^ 0x9e3779b9, x * .16 + 3, z * .16 + 5);
            const ridge = meadowNoise(seed ^ 0x7f4a7c15, x * .20 + 7, z * .20 + 2);
            const score = grove * .7 + edge + (1 - glade) * .3 + nextRandom(rng) * .25;
            candidates.push({ x, z, score, glade, ridge });
        }
    }

    const occupied = new Set<number>();
    const steps = openSteps(size, (x, z) => !isWater(x, z) && !isBlocked?.(x, z), canStep);

    const features: GladeFeature[] = [];
    const solidFeatures: Tile[] = [];

    // 1. Place rocky hills / mountain ridges first to shape natural detours and overlooks.
    if (hillTarget > 0) {
        const ridgeOrder = [...candidates].sort((a, b) => b.ridge - a.ridge);
        for (const { x, z } of ridgeOrder) {
            if (solidFeatures.length >= hillTarget) break;
            if (x < 1 || z < 1 || x >= size - 1 || z >= size - 1) continue;
            if (isRocky && !isRocky(x, z)) continue;
            if (features.some(({ tile: [fx, fz] }) => Math.hypot(fx - x, fz - z) < 3.6)) continue;
            const key = x + z * size;
            occupied.add(key);
            if (!allTargetsReachable(size, arrival, targets, steps, occupied)) {
                occupied.delete(key);
                continue;
            }
            const variant = Math.floor(nextRandom(rng) * 3);
            features.push({ kind: "hill", tile: [x, z], variant });
            solidFeatures.push([x, z]);
        }
    }

    // 2. Place spaced wooded groves balanced across all 4 quadrants first so no side of a region looks barren.
    candidates.sort((a, b) => b.score - a.score);
    const trees: TreeSpec[] = [];
    const half = size / 2;
    const tryPlaceTree = (x: number, z: number) => {
        const key = x + z * size;
        if (occupied.has(key)) return false;
        const px = x + .22 + nextRandom(rng) * .56;
        const pz = z + .22 + nextRandom(rng) * .56;
        if (trees.some(([tx, tz]) => Math.hypot(tx - px, tz - pz) < minTreeSpacing)) return false;
        if (solidFeatures.some(([hx, hz]) => Math.hypot(hx + .5 - px, hz + .5 - pz) < 1.8)) return false;
        occupied.add(key);
        if (!allTargetsReachable(size, arrival, targets, steps, occupied)) {
            occupied.delete(key);
            return false;
        }
        const height = Math.round(42 + nextRandom(rng) * 14);
        trees.push([Number(px.toFixed(2)), Number(pz.toFixed(2)), height]);
        return true;
    };

    const quadrantQuota = Math.max(2, Math.floor(treeTarget * 0.18));
    for (let q = 0; q < 4; q++) {
        let placed = 0;
        const wantRight = (q & 1) === 1;
        const wantBottom = (q & 2) === 2;
        for (const { x, z } of candidates) {
            if (placed >= quadrantQuota || trees.length >= treeTarget) break;
            if ((x >= half) !== wantRight || (z >= half) !== wantBottom) continue;
            if (tryPlaceTree(x, z)) placed++;
        }
    }
    for (const { x, z } of candidates) {
        if (trees.length >= treeTarget) break;
        tryPlaceTree(x, z);
    }

    const bushes: Tile[] = [];
    if (bushTarget > 0) {
        for (const { x, z } of candidates) {
            if (bushes.length >= bushTarget) break;
            const key = x + z * size;
            if (occupied.has(key)) continue;
            const px = x + .25 + nextRandom(rng) * .50;
            const pz = z + .25 + nextRandom(rng) * .50;
            if (trees.some(([tx, tz]) => Math.hypot(tx - px, tz - pz) < 1.6)) continue;
            if (bushes.some(([bx, bz]) => Math.hypot(bx - px, bz - pz) < 1.8)) continue;
            occupied.add(key);
            if (!allTargetsReachable(size, arrival, targets, steps, occupied)) {
                occupied.delete(key);
                continue;
            }
            bushes.push([Number(px.toFixed(2)), Number(pz.toFixed(2))]);
        }
    }

    // 3. Dress open glades with ponds, boulders, fallen logs, stumps, ferns, and wildflowers.
    if (featureTarget > 0) {
        const gladeOrder = [...candidates].sort((a, b) => b.glade - a.glade);
        const kinds: GladeFeature["kind"][] = ["pond", "boulder", "log", "wildflowers", "fern", "stump"];
        const softKinds: GladeFeature["kind"][] = ["wildflowers", "log", "fern", "pond", "stump", "wildflowers"];
        let placed = 0;
        for (const { x, z } of gladeOrder) {
            if (placed >= featureTarget) break;
            const key = x + z * size;
            if (occupied.has(key)) continue;
            if (features.some(({ tile: [fx, fz] }) => Math.hypot(fx - x, fz - z) < 3.0)) continue;
            // Stone goes where the terrain explains it; open ground gets the softer kinds.
            const rocky = isRocky?.(x, z);
            const kind = rocky ? "boulder" : isRocky ? softKinds[placed % softKinds.length]! : kinds[placed % kinds.length]!;
            const variant = Math.floor(nextRandom(rng) * 3);
            const solid = kind === "pond" || kind === "boulder" || kind === "log" || kind === "stump";
            if (solid) {
                occupied.add(key);
                if (!allTargetsReachable(size, arrival, targets, steps, occupied)) {
                    occupied.delete(key);
                    continue;
                }
                solidFeatures.push([x, z]);
            }
            features.push({ kind, tile: [x, z], variant });
            placed++;
        }
    }

    return { trees, bushes, features, solidFeatures };
}
