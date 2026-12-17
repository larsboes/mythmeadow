import { Zone } from "../../domain/map";
import { Ground, type GroundKind } from "../../domain/terrain/ground";
import type { Region } from "../../domain/terrain/region";
import { courtOutline } from "../../domain/willowbank";
import { LEVEL_HEIGHT } from "../render/scene/projection";
import { groundHeight, valueNoise } from "./ground-mesh";
import { isSink, LEVEL_RISE, type TileSampler, WATER_DROP } from "./terrain-mesh";
import { type Biome, biomeOf } from "./biomes";
import { CANOPY, nearestDistrict, ownerOf, VERGE } from "./verge";

/**
 * Small rule-based generators that dress a district with placed detail, in the spirit of the
 * [diorama research](../../../docs/project/archive/diorama-research-2026-12-16.md): coarse authored
 * input (terrain rows, trees, features) in, many small placed pieces out. Every rule is deterministic
 * for one region, so co-op players and repeated visits see the same valley.
 */
export const DetailKind = {
    TreeTrunk: 0, TreeCrown: 1, Bush: 2, Boulder: 3, Tuft: 4, Flower: 5, Cobble: 6, Reed: 7, Log: 8, Stump: 9, Fern: 10,
    Ledge: 11, Plank: 12, Rail: 13, LilyPad: 14, Canopy: 15, Pine: 16, SnowPine: 17, Paver: 18,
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
    [DetailKind.TreeTrunk]: 900, [DetailKind.TreeCrown]: 900, [DetailKind.Bush]: 900, [DetailKind.Boulder]: 600,
    [DetailKind.Tuft]: 1500, [DetailKind.Flower]: 900, [DetailKind.Cobble]: 900, [DetailKind.Reed]: 500,
    [DetailKind.Log]: 60, [DetailKind.Stump]: 60, [DetailKind.Fern]: 400, [DetailKind.Ledge]: 600,
    [DetailKind.Plank]: 400, [DetailKind.Rail]: 300, [DetailKind.LilyPad]: 200, [DetailKind.Canopy]: 900, [DetailKind.Pine]: 900, [DetailKind.SnowPine]: 900, [DetailKind.Paver]: 500,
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

/**
 * Place every detail instance for one district. `keepClear` names district tiles where a prop stands,
 * so no grass or flowers grow through it. Ground the region blocks, such as a house, stays clear too.
 */
export function districtDetail(region: Region, sample: TileSampler, keepClear: (x: number, z: number) => boolean = () => false): DetailInstance[] {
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
    const zone = ownerOf(ox, oz);
    const biome = biomeOf(zone);
    placeTrees(region, biome, emit);
    placeFeatures(region, emit, seed);
    placeSpans(region, sample, emit);
    const court = pavedCourts[zone ?? -1];
    if (court) layCourt(court, ox, oz, seed, emit);
    for (let z = 0; z < region.size; z++) {
        for (let x = 0; x < region.size; x++) {
            const kind = region.terrain.kind(x, z);
            if (kind === undefined) continue;
            // No grass grows through a paved court.
            const open = kind !== Ground.Grass || (region.isWalkable(x, z) && !keepClear(x, z) && !(court && inside(court, x, z)));
            dressTile(kind, biome, ox + x, oz + z, seed, sample, emit, open);
        }
    }
    plantVerge(region, biome, seed, emit);
    return out;
}

/** Districts with a paved court, by the court's outline in district tiles. */
const pavedCourts: Readonly<Record<number, readonly (readonly [number, number])[]>> = { [Zone.Willowbank]: courtOutline };
/** Spacing of court stones along x and z, in tiles. Rows are offset like laid cobbles. */
const PAVER_STEP = [0.3, 0.26] as const;

/** True when (x, z) lies inside the closed `outline`. */
function inside(outline: readonly (readonly [number, number])[], x: number, z: number) {
    let within = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const [ax, az] = outline[i]!, [bx, bz] = outline[j]!;
        if ((az > z) !== (bz > z) && x < ax + ((z - az) / (bz - az)) * (bx - ax)) within = !within;
    }
    return within;
}

/** Flat worn stones in rows inside a court's outline, with a few gaps, as the 2D view paints them. */
function layCourt(outline: readonly (readonly [number, number])[], ox: number, oz: number, seed: number, emit: Emit) {
    const xs = outline.map(([x]) => x), zs = outline.map(([, z]) => z);
    let row = 0;
    for (let z = Math.min(...zs); z < Math.max(...zs); z += PAVER_STEP[1], row++) {
        for (let x = Math.min(...xs) + (row % 2) * PAVER_STEP[0] / 2; x < Math.max(...xs); x += PAVER_STEP[0]) {
            const roll = (salt: number) => hash01(seed, Math.round(x * 100), Math.round(z * 100), salt);
            // The outline is drawn around tile centers; the mesh puts a tile's center half a tile in.
            const px = x + 0.5 + (roll(1) - 0.5) * 0.08, pz = z + 0.5 + (roll(2) - 0.5) * 0.06;
            if (roll(3) < 0.14 || !inside(outline, px - 0.5, pz - 0.5)) continue;
            emit(DetailKind.Paver, ox + px, oz + pz, [0.2 + roll(4) * 0.09, 0.05, 0.17 + roll(5) * 0.07], roll(6) * 0.5 - 0.25, Math.floor(roll(7) * 4), 0.012);
        }
    }
}

/** Tiles between far canopy mounds. A mound is wide enough to close the gap to the next one. */
const CANOPY_STEP = 2;

/**
 * Forest around the district: real trees on the verge tiles it owns, then broad canopy mounds out to
 * the lowland. A mound stands for several treetops and sinks with distance, so the far forest is cheap
 * and settles into the lowland.
 */
function plantVerge(region: Region, biome: Biome, seed: number, emit: Emit) {
    const [ox, oz] = region.origin;
    const zone = ownerOf(ox, oz), reach = VERGE + CANOPY;
    for (let z = oz - reach; z < oz + region.size + reach; z++) {
        for (let x = ox - reach; x < ox + region.size + reach; x++) {
            const near = nearestDistrict(x, z);
            if (!near || near.zone !== zone) continue;
            const roll = (salt: number) => hash01(seed, x, z, salt);
            if (near.distance <= VERGE && roll(80) < 0.78) {
                plantTree(emit, biome, x + 0.2 + roll(81) * 0.6, z + 0.2 + roll(82) * 0.6, 2.1 + roll(83) * 1.3, FOREST_CROWN + Math.floor(roll(84) * FOREST_CROWNS), roll(85));
            }
            // Mounds start on the last verge row, so they hide the verge's outer drop.
            if (near.distance >= VERGE && x % CANOPY_STEP === 0 && z % CANOPY_STEP === 0) {
                const width = CANOPY_STEP * (1.25 + roll(86) * 0.5);
                emit(DetailKind.Canopy, x + roll(87) * CANOPY_STEP, z + roll(88) * CANOPY_STEP, [width, 2.8 + roll(89) * 1.2, width], roll(90) * 6,
                    biome.frosted ? SNOW_CANOPY : Math.floor(roll(91) * FOREST_CROWNS), near.level * LEVEL_RISE + 0.5 - (near.distance - VERGE) * 0.12);
            }
        }
    }
}

/** A meadow tree stands this much taller than its 2D sprite size suggests, to match the painted trees. */
const TREE_SCALE = 1.4;
/** Crown looks for meadow trees and for forest trees, as indices into the crown's looks. */
const MEADOW_CROWNS = 5, FOREST_CROWN = 5, FOREST_CROWNS = 3;
/** The russet meadow crown, kept rare, and the count of green pine looks, and the snowy canopy look after the green ones. */
const RUSSET_CROWN = 4, RUSSET_SHARE = 0.07, PINE_LOOKS = 3, SNOW_CANOPY = 3;

/** One tree: a trunk and a crown. `look` picks the crown color; every tenth trunk is a pale birch. */
function plantTree(emit: Emit, biome: Biome, wx: number, wz: number, height: number, look: number, roll: number, tree?: number) {
    const girth = 0.1 + height * 0.035;
    // The pine roll reuses `roll` at another scale, so a tree keeps its kind when the district reloads.
    if ((roll * 7.31) % 1 < biome.pine) {
        emit(DetailKind.TreeTrunk, wx, wz, [girth * 0.8, height * 0.3, girth * 0.8], roll * 6, 2, height * 0.15, tree);
        emit(biome.frosted ? DetailKind.SnowPine : DetailKind.Pine, wx, wz, [height * 0.5, height * 1.05, height * 0.5], roll * 6, biome.frosted ? 0 : Math.floor(roll * PINE_LOOKS), height * 0.7, tree);
        return;
    }
    const trunk = roll < 0.12 ? 1 : look >= FOREST_CROWN ? 2 : 0;
    emit(DetailKind.TreeTrunk, wx, wz, [girth, height * 0.5, girth], roll * 6, trunk, height * 0.25, tree);
    const spread = height * (0.56 + roll * 0.28);
    emit(DetailKind.TreeCrown, wx, wz, [spread, height * (0.76 - roll * 0.18), height * 0.69], roll * 6, look, height * 0.72, tree);
}

function placeTrees(region: Region, biome: Biome, emit: Emit) {
    const [ox, oz] = region.origin;
    for (const [index, [x, z, size]] of region.trees.entries()) {
        // Tree positions are continuous tile coordinates; `size` is the 2D sprite height in pixels.
        const height = (size / PIXELS_PER_UNIT) * TREE_SCALE;
        const roll = hash01(size, Math.floor(x * 10), Math.floor(z * 10), 1);
        plantTree(emit, biome, ox + x, oz + z, height, roll < RUSSET_SHARE ? RUSSET_CROWN : Math.floor(roll * (MEADOW_CROWNS - 1)), hash01(size, Math.floor(x * 10), Math.floor(z * 10), 2), index);
    }
    for (const [x, z] of region.bushes) emit(DetailKind.Bush, ox + x + 0.5, oz + z + 0.5, [0.8, 0.6, 0.8], x + z, Math.floor(x + z) % 3, 0.22);
}

function placeFeatures(region: Region, emit: Emit, seed: number) {
    const [ox, oz] = region.origin;
    for (const { kind, tile: [x, z], variant } of region.features) {
        const wx = ox + x + 0.5, wz = oz + z + 0.5;
        const yaw = hash01(seed, wx, wz, 2) * Math.PI * 2;
        if (kind === "boulder") emit(DetailKind.Boulder, wx, wz, [0.8, 0.55, 0.7], yaw, variant % 3, 0.15);
        else if (kind === "log") emit(DetailKind.Log, wx, wz, [1.1, 0.24, 0.24], yaw, 0, 0.12);
        else if (kind === "stump") emit(DetailKind.Stump, wx, wz, [0.32, 0.3, 0.32], yaw, 0, 0.15);
        else if (kind === "fern") {
            for (let i = 0; i < 3; i++) emit(DetailKind.Fern, wx + (hash01(seed, wx, wz, 10 + i) - 0.5) * 0.7, wz + (hash01(seed, wx, wz, 20 + i) - 0.5) * 0.7, [0.55, 0.34, 0.55], yaw + i * 2, i % 2, 0.17);
        } else if (kind === "wildflowers") {
            for (let i = 0; i < 9; i++) {
                emit(DetailKind.Flower, wx + (hash01(seed, wx, wz, 30 + i) - 0.5) * 1.6, wz + (hash01(seed, wx, wz, 40 + i) - 0.5) * 1.6,
                    [0.2, 0.22, 0.2], hash01(seed, wx, wz, 50 + i) * 6, 0, 0.11);
            }
        }
    }
}

const QUARTER = Math.PI / 2;
/** How high a handrail stands above its deck. */
const RAIL_HEIGHT = 0.36;
/** How far a plank's center floats above its deck level, and how thick a plank is. */
const PLANK_LIFT = 0.05, PLANK_THICKNESS = 0.06;
/** The plank tops above a deck's level: where a walker on a bridge or a deck stands. */
export const DECK_TOP = PLANK_LIFT + PLANK_THICKNESS / 2;

/** Height of the furrows where a player can stand on a garden plot. */
export const BED_TOP = 0.11;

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
        at(DetailKind.Plank, alongX ? wx + t : wx + 0.5, alongX ? wz + 0.5 : wz + t, [0.29, PLANK_THICKNESS, 0.98], i % 2, PLANK_LIFT);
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
function dressTile(kind: GroundKind, biome: Biome, wx: number, wz: number, seed: number, sample: TileSampler, emit: Emit, open: boolean) {
    const roll = (salt: number) => hash01(seed, wx, wz, salt);
    const near = (match: (kind: GroundKind) => boolean) =>
        neighbors.filter(([dx, dz]) => { const n = sample(wx + dx, wz + dz); return n !== undefined && match(n.kind); });
    if (kind === Ground.Grass && open) {
        // Grass grows in drifts: a broad noise decides where clumps and flowers gather.
        const lush = valueNoise(wx * 0.31 + 7, wz * 0.31 - 3);
        const clumps = lush > 0.64 ? 4 : lush > 0.42 ? 2 : roll(3) < 0.25 ? 1 : 0;
        for (let i = 0; i < clumps; i++) {
            const size = 0.17 + roll(6 + i * 4) * 0.14;
            emit(DetailKind.Tuft, wx + roll(4 + i * 4), wz + roll(5 + i * 4), [size * 1.3, size, size * 1.3], roll(7 + i * 4) * 6, Math.floor(roll(60 + i) * 3), size / 2);
        }
        const bloom = valueNoise(wx * 0.27 - 19, wz * 0.27 + 11);
        // Group the flowers around one patch center. Keep the whole drift on the open tile.
        const flowers = bloom > 0.7 ? 5 : bloom > 0.58 || roll(82) < 0.13 ? 3 : 0;
        const cx = wx + 0.32 + roll(84) * 0.36, cz = wz + 0.32 + roll(85) * 0.36;
        for (let i = 0; i < flowers; i++) {
            const angle = 2.4 * i + roll(86) * 6, r = 0.13 * Math.sqrt(i);
            const size = 0.13 + roll(90 + i) * 0.14;
            emit(DetailKind.Flower, cx + Math.cos(angle) * r, cz + Math.sin(angle) * r, [size, size, size], angle, 0, size / 2);
        }
    } else if (kind === Ground.Thicket) {
        // Thicket is forest: a tall dark tree on most tiles, with undergrowth between the trunks.
        if (roll(12) < 0.72) plantTree(emit, biome, wx + 0.2 + roll(13) * 0.6, wz + 0.2 + roll(14) * 0.6, 2 + roll(15) * 1.1, FOREST_CROWN + Math.floor(roll(16) * FOREST_CROWNS), roll(17));
        emit(DetailKind.Bush, wx + 0.2 + roll(64) * 0.6, wz + 0.2 + roll(65) * 0.6, [0.8, 0.6, 0.8], roll(66) * 6, 2, 0.22);
        if (roll(67) < 0.4) emit(DetailKind.Fern, wx + roll(68), wz + roll(69), [0.5, 0.32, 0.5], roll(70) * 6, 0, 0.16);
    } else if (kind === Ground.Briar) {
        for (let i = 0; i < 2; i++) emit(DetailKind.Bush, wx + 0.25 + roll(12 + i) * 0.5, wz + 0.25 + roll(14 + i) * 0.5, [0.75, 0.55, 0.75], roll(71 + i) * 6, 1, 0.2);
    } else if (kind === Ground.Rock) {
        emit(DetailKind.Boulder, wx + 0.5, wz + 0.5, [0.9, 0.6 + roll(16) * 0.4, 0.85], roll(17) * 6, Math.floor(roll(72) * 3), 0.2);
    } else if (kind === Ground.Path || kind === Ground.Stairs) {
        // A few half-sunk stones where a path meets grass, so a road reads as worn in, not painted on.
        for (const [dx, dz] of near((n) => n === Ground.Grass)) {
            const salt = 18 + (dx + 1) * 3 + (dz + 1) * 7;
            // Grass leans over the edge from the meadow side.
            if (roll(salt + 80) < 0.55) {
                const t = roll(salt + 81), out = 1.04 + roll(salt + 82) * 0.14, size = 0.16 + roll(salt + 83) * 0.1;
                const [x, z] = dx === 0 ? [wx + t, wz + (dz > 0 ? out : 1 - out)] : [wx + (dx > 0 ? out : 1 - out), wz + t];
                emit(DetailKind.Tuft, x, z, [size * 1.3, size, size * 1.3], roll(salt + 84) * 6, Math.floor(roll(salt + 85) * 3), size / 2);
            }
            const stones = 1 + Math.floor(roll(salt) * 3);
            for (let i = 0; i < stones; i++) {
                const t = 0.1 + roll(salt + 30 + i) * 0.8, off = 0.77 + roll(salt + 40 + i) * 0.25;
                const [x, z] = dx === 0 ? [wx + t, wz + (dz > 0 ? off : 1 - off)] : [wx + (dx > 0 ? off : 1 - off), wz + t];
                const size = 0.07 + roll(salt + 50 + i) * 0.18;
                emit(DetailKind.Cobble, x, z, [size, size * 0.2, size * 0.7], roll(salt + 60 + i) * 6, Math.floor(roll(salt + 70 + i) * 3), 0.02);
            }
        }
    } else if (kind === Ground.Bridge || kind === Ground.Deck) {
        // A bridge runs between its banks, so its rails stand on the sides that face water.
        const wet = near(isSink);
        const alongX = wet.some(([, dz]) => dz !== 0) || wet.length === 0;
        const rails = wet.map(([dx, dz]) => alongX ? dz : dx).filter((side) => side !== 0);
        layDeck(emit, sample, wx, wz, alongX ? 0 : QUARTER, sample(wx, wz)!.level * LEVEL_RISE, rails);
    } else if (kind === Ground.Water) {
        const banks = near((n) => n === Ground.Grass || n === Ground.Sand || n === Ground.Path);
        const surface = sample(wx, wz)!.level * LEVEL_RISE - WATER_DROP;
        // Reeds and worn stones gather at a bank; lily pads float on open water.
        for (const [dx, dz] of banks) {
            const x = wx + 0.5 + dx * 0.36 + (roll(24) - 0.5) * 0.3, z = wz + 0.5 + dz * 0.36 + (roll(25) - 0.5) * 0.3;
            if (roll(26 + dx + dz * 2) < 0.42) emit(DetailKind.Reed, x, z, [0.5, 0.75 + roll(31) * 0.35, 0.5], roll(27) * 6, 0, surface + 0.3 - groundHeight(sample, x, z));
            const salt = 120 + 4 * (dx + 2 * dz);
            const stones = roll(salt) < 0.44 ? 0 : 1 + Math.floor(roll(salt + 1) * 3);
            for (let i = 0; i < stones; i++) {
                const px = x + dz * (i - 1) * 0.17, pz = z + dx * (i - 1) * 0.17;
                const size = (0.25 + roll(salt + 2) * 0.24) * (1 - 0.25 * i);
                emit(DetailKind.Boulder, px, pz, [size, size * 0.66, size * 0.75], roll(30 + i) * 6,
                    Math.floor(roll(73 + i) * 3), surface - groundHeight(sample, px, pz));
            }
        }
        if (roll(74) < (banks.length ? 0.18 : 0.25)) {
            const x = wx + 0.3 + roll(75) * 0.4, z = wz + 0.3 + roll(76) * 0.4, size = 0.3 + roll(77) * 0.2;
            emit(DetailKind.LilyPad, x, z, [size, size, size], roll(78) * 6, 0, surface + 0.012 - groundHeight(sample, x, z));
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
