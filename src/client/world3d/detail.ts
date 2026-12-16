import { Ground, type GroundKind } from "../../domain/terrain/ground";
import type { Region } from "../../domain/terrain/region";
import { LEVEL_HEIGHT } from "../render/scene/projection";
import { groundHeight } from "./ground-mesh";
import { isSink, LEVEL_RISE, type TileSampler } from "./terrain-mesh";

/**
 * Small rule-based generators that dress a district with placed detail, in the spirit of the
 * [diorama research](../../../docs/project/archive/diorama-research-2026-12-16.md): coarse authored
 * input (terrain rows, trees, features) in, many small placed pieces out. Every rule is deterministic
 * for one region, so co-op players and repeated visits see the same valley.
 */
export const DetailKind = {
    TreeTrunk: 0, TreeCrown: 1, Bush: 2, Boulder: 3, Tuft: 4, Flower: 5, Cobble: 6, Reed: 7, Log: 8, Stump: 9, Fern: 10,
    Ledge: 11, Plank: 12, Rail: 13,
} as const;
export type DetailKind = typeof DetailKind[keyof typeof DetailKind];

export type DetailInstance = {
    readonly kind: DetailKind;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Non-uniform scale in world units. */
    readonly scale: readonly [number, number, number];
    readonly yaw: number;
    /** Picks a color or shape variant for kinds that have several. */
    readonly variant: number;
    /** The index in `region.trees` for a trunk or crown, so a felled tree can leave the scene. */
    readonly tree?: number;
};

/**
 * The most instances one district may place, per kind. A rule stops at its limit, so a dense map never
 * turns into a slow frame. The unit test checks every district against these limits.
 */
export const detailBudget: Readonly<Record<DetailKind, number>> = {
    [DetailKind.TreeTrunk]: 400, [DetailKind.TreeCrown]: 400, [DetailKind.Bush]: 900, [DetailKind.Boulder]: 500,
    [DetailKind.Tuft]: 1500, [DetailKind.Flower]: 800, [DetailKind.Cobble]: 1500, [DetailKind.Reed]: 700,
    [DetailKind.Log]: 60, [DetailKind.Stump]: 60, [DetailKind.Fern]: 300, [DetailKind.Ledge]: 600,
    [DetailKind.Plank]: 400, [DetailKind.Rail]: 300,
};

/** 2D art sizes are pixels; terrace height sets the ratio to world units. */
export const PIXELS_PER_UNIT = LEVEL_HEIGHT / LEVEL_RISE;

/** A stable value in [0, 1) for one tile, seed and rule. */
export function hash01(seed: number, x: number, z: number, salt: number) {
    let h = (seed ^ Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(z + 0x7f4a, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

type Emit = (kind: DetailKind, x: number, z: number, scale: readonly [number, number, number], yaw?: number, variant?: number, lift?: number, tree?: number) => void;

/** Place every detail instance for one district. */
export function districtDetail(region: Region, sample: TileSampler): DetailInstance[] {
    const out: DetailInstance[] = [];
    const counts = new Map<DetailKind, number>();
    const emit: Emit = (kind, x, z, scale, yaw = 0, variant = 0, lift = 0, tree) => {
        const count = counts.get(kind) ?? 0;
        if (count >= detailBudget[kind]) return;
        counts.set(kind, count + 1);
        out.push({ kind, x, y: groundHeight(sample, x, z) + lift, z, scale, yaw, variant, ...(tree !== undefined && { tree }) });
    };
    const [ox, oz] = region.origin;
    const seed = region.terrain.size * 7919 + ox * 31 + oz;
    placeTrees(region, emit);
    placeFeatures(region, emit, seed);
    placeSpans(region, sample, emit);
    for (let z = 0; z < region.size; z++) {
        for (let x = 0; x < region.size; x++) {
            const kind = region.terrain.kind(x, z);
            if (kind === undefined) continue;
            dressTile(kind, ox + x, oz + z, seed, sample, emit);
        }
    }
    return out;
}

function placeTrees(region: Region, emit: Emit) {
    const [ox, oz] = region.origin;
    for (const [index, [x, z, size]] of region.trees.entries()) {
        // Tree positions are continuous tile coordinates; `size` is the 2D sprite height in pixels.
        const height = size / PIXELS_PER_UNIT;
        const wx = ox + x, wz = oz + z;
        const variant = Math.floor(hash01(size, Math.floor(x * 10), Math.floor(z * 10), 1) * 5);
        emit(DetailKind.TreeTrunk, wx, wz, [0.16, height * 0.45, 0.16], 0, 0, height * 0.225, index);
        emit(DetailKind.TreeCrown, wx, wz, [height * 0.68, height * 0.6, height * 0.68], 0, variant, height * 0.66, index);
    }
    for (const [x, z] of region.bushes) emit(DetailKind.Bush, ox + x + 0.5, oz + z + 0.5, [0.7, 0.5, 0.7], 0, 0, 0.18);
}

function placeFeatures(region: Region, emit: Emit, seed: number) {
    const [ox, oz] = region.origin;
    for (const { kind, tile: [x, z], variant } of region.features) {
        const wx = ox + x + 0.5, wz = oz + z + 0.5;
        const yaw = hash01(seed, wx, wz, 2) * Math.PI * 2;
        if (kind === "boulder") emit(DetailKind.Boulder, wx, wz, [0.8, 0.55, 0.7], yaw, variant, 0.15);
        else if (kind === "log") emit(DetailKind.Log, wx, wz, [1.1, 0.24, 0.24], yaw, variant, 0.12);
        else if (kind === "stump") emit(DetailKind.Stump, wx, wz, [0.32, 0.3, 0.32], yaw, variant, 0.15);
        else if (kind === "fern") {
            for (let i = 0; i < 3; i++) emit(DetailKind.Fern, wx + (hash01(seed, wx, wz, 10 + i) - 0.5) * 0.7, wz + (hash01(seed, wx, wz, 20 + i) - 0.5) * 0.7, [0.35, 0.3, 0.35], yaw + i * 2);
        } else if (kind === "wildflowers") {
            for (let i = 0; i < 9; i++) {
                emit(DetailKind.Flower, wx + (hash01(seed, wx, wz, 30 + i) - 0.5) * 1.6, wz + (hash01(seed, wx, wz, 40 + i) - 0.5) * 1.6,
                    [0.07, 0.07, 0.07], 0, Math.floor(hash01(seed, wx, wz, 50 + i) * 4), 0.12);
            }
        }
    }
}

const QUARTER = Math.PI / 2;
/** How high a handrail stands above its deck. */
const RAIL_HEIGHT = 0.36;

/**
 * Three planks across one deck tile and a handrail on each side in `rails`. `yaw` 0 walks along x. The
 * deck lies flat at height `y`, whatever the ground does below it.
 */
function layDeck(emit: Emit, sample: TileSampler, wx: number, wz: number, yaw: number, y: number, rails: readonly number[]) {
    const alongX = yaw === 0;
    const at = (kind: DetailKind, x: number, z: number, scale: readonly [number, number, number], variant: number, above: number) =>
        emit(kind, x, z, scale, yaw, variant, y + above - groundHeight(sample, x, z));
    for (let i = 0; i < 3; i++) {
        const t = (i + 0.5) / 3;
        at(DetailKind.Plank, alongX ? wx + t : wx + 0.5, alongX ? wz + 0.5 : wz + t, [0.29, 0.06, 0.98], i % 2, 0.05);
    }
    for (const side of rails) {
        const edge = 0.5 + side * 0.46;
        const [rx, rz] = alongX ? [wx + 0.5, wz + edge] : [wx + edge, wz + 0.5];
        at(DetailKind.Rail, rx, rz, [1, 0.05, 0.05], 0, RAIL_HEIGHT);
        at(DetailKind.Rail, rx, rz, [0.07, RAIL_HEIGHT, 0.07], 0, RAIL_HEIGHT / 2);
    }
}

/** Rope bridges: a railed deck at the span's level, above the ground it crosses. */
function placeSpans(region: Region, sample: TileSampler, emit: Emit) {
    const [ox, oz] = region.origin;
    for (const span of region.spans) {
        for (let run = span.from + 1; run < span.to; run++) {
            const [x, z] = span.axis === "x" ? [ox + run, oz + span.line] : [ox + span.line, oz + run];
            layDeck(emit, sample, x, z, span.axis === "x" ? 0 : QUARTER, span.level * LEVEL_RISE, [-1, 1]);
        }
    }
}

/** Rules that read one tile and its neighbors. */
function dressTile(kind: GroundKind, wx: number, wz: number, seed: number, sample: TileSampler, emit: Emit) {
    const roll = (salt: number) => hash01(seed, wx, wz, salt);
    const near = (match: (kind: GroundKind) => boolean) =>
        neighbors.filter(([dx, dz]) => { const n = sample(wx + dx, wz + dz); return n !== undefined && match(n.kind); });
    if (kind === Ground.Grass) {
        if (roll(3) < 0.45) emit(DetailKind.Tuft, wx + roll(4), wz + roll(5), [0.22, 0.18 + roll(6) * 0.12, 0.22], roll(7) * 6);
        if (roll(8) < 0.06) emit(DetailKind.Flower, wx + roll(9), wz + roll(10), [0.06, 0.06, 0.06], 0, Math.floor(roll(11) * 4), 0.1);
    } else if (kind === Ground.Thicket || kind === Ground.Briar) {
        for (let i = 0; i < 2; i++) emit(DetailKind.Bush, wx + 0.25 + roll(12 + i) * 0.5, wz + 0.25 + roll(14 + i) * 0.5, [0.75, 0.55, 0.75], 0, kind === Ground.Briar ? 1 : 0, 0.2);
    } else if (kind === Ground.Rock) {
        emit(DetailKind.Boulder, wx + 0.5, wz + 0.5, [0.9, 0.6 + roll(16) * 0.4, 0.85], roll(17) * 6, 0, 0.2);
    } else if (kind === Ground.Path || kind === Ground.Stairs) {
        // Border stones where a path meets grass, so roads read as laid rather than painted.
        for (const [dx, dz] of near((n) => n === Ground.Grass)) {
            for (let i = 0; i < 3; i++) {
                const t = (i + 0.2 + roll(18 + i) * 0.6) / 3;
                const along = dx === 0 ? [wx + t, wz + (dz > 0 ? 0.94 : 0.06)] : [wx + (dx > 0 ? 0.94 : 0.06), wz + t];
                emit(DetailKind.Cobble, along[0]!, along[1]!, [0.16, 0.07, 0.13], roll(21 + i) * 3, 0, 0.02);
            }
        }
    } else if (kind === Ground.Bridge || kind === Ground.Deck) {
        // A bridge runs between its banks, so its rails stand on the sides that face water.
        const wet = near(isSink);
        const alongX = wet.some(([, dz]) => dz !== 0) || wet.length === 0;
        const rails = wet.map(([dx, dz]) => alongX ? dz : dx).filter((side) => side !== 0);
        layDeck(emit, sample, wx, wz, alongX ? 0 : QUARTER, sample(wx, wz)!.level * LEVEL_RISE, rails);
    } else if (kind === Ground.Water) {
        // Reeds stand in the shallows next to a bank.
        if (near((n) => n === Ground.Grass || n === Ground.Sand).length > 0 && roll(24) < 0.5) {
            for (let i = 0; i < 3; i++) emit(DetailKind.Reed, wx + 0.2 + roll(25 + i) * 0.6, wz + 0.2 + roll(28 + i) * 0.6, [0.04, 0.45 + roll(31 + i) * 0.25, 0.04], 0, 0, 0.2);
        }
    }
    // Ledge stones at the foot of a cliff that rises from this tile.
    const here = sample(wx, wz);
    if (!here) return;
    for (const [dx, dz] of neighbors) {
        const up = sample(wx + dx, wz + dz);
        if (!up || up.level <= here.level || kind === Ground.Water || roll(32 + dx + dz * 3) > 0.55) continue;
        emit(DetailKind.Ledge, wx + 0.5 + dx * 0.42, wz + 0.5 + dz * 0.42, [0.35 + roll(40) * 0.2, 0.22, 0.3], roll(41) * 6, 0, 0.06);
    }
}
