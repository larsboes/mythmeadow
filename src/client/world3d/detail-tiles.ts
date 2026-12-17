import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { groundHeight, valueNoise } from "./ground-mesh";
import { isSink, LEVEL_RISE, type TileSampler, WATER_DROP } from "./terrain-mesh";
import type { Biome } from "./biomes";
import { DetailKind, type Emit, hash01 } from "./detail-kinds";
import { FOREST_CROWN, FOREST_CROWNS, nearWater, plantTree, plantWillow } from "./detail-trees";
import type { LaneStyle } from "./district-dress";

/** Rules that dress one tile from its ground kind and its neighbors. */

const neighbors = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

export const QUARTER = Math.PI / 2;
/** How high a handrail stands above its deck. */
const RAIL_HEIGHT = 0.36;
/** How far a plank's center floats above its deck level, and how thick a plank is. */
const PLANK_LIFT = 0.05, PLANK_THICKNESS = 0.06;
/** The plank tops above a deck's level: where a walker on a bridge or a deck stands. */
export const DECK_TOP = PLANK_LIFT + PLANK_THICKNESS / 2;

/** Height of the furrows where a player can stand on a garden plot. */
export const BED_TOP = 0.11;

/** Flower colors, as the flower shape's variants. A drift picks one color by noise, so patches of one color gather. */
const FLOWER_COLORS = 5;

/**
 * Three planks across one deck tile and a handrail on each side in `rails`. `yaw` 0 walks along x. The
 * deck lies flat at height `y`, whatever the ground does below it.
 */
export function layDeck(emit: Emit, sample: TileSampler, wx: number, wz: number, yaw: number, y: number, rails: readonly number[]) {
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

/** True when nothing stands on world tile (wx, wz): open ground that a path's edge or a bed's edging may reach onto. */
export type ClearAt = (wx: number, wz: number) => boolean;

type Tile = {
    readonly wx: number; readonly wz: number; readonly roll: (salt: number) => number; readonly emit: Emit; readonly sample: TileSampler; readonly biome: Biome;
    readonly clear: ClearAt; readonly lane?: LaneStyle;
};

/**
 * Meadow grass: clumps where a broad noise runs lush, tall grass in its lushest patches, flower
 * clusters in drifts of one color, and now and then a flowering shrub.
 */
function dressMeadow({ wx, wz, roll, emit, biome }: Tile) {
    const lush = valueNoise(wx * 0.31 + 7, wz * 0.31 - 3);
    if (biome.cover !== undefined) coverPatch(wx, wz, roll, emit, biome.cover);
    else {
        const clumps = lush > 0.64 ? 3 : lush > 0.42 ? 2 : roll(3) < 0.3 ? 1 : 0;
        for (let i = 0; i < clumps; i++) {
            const size = 0.2 + roll(6 + i * 4) * 0.16;
            emit(DetailKind.Tuft, wx + roll(4 + i * 4), wz + roll(5 + i * 4), [size * 1.3, size, size * 1.3], roll(7 + i * 4) * 6, Math.floor(roll(60 + i) * 3), size / 2);
        }
    }
    if (lush > 0.72 && roll(9) < 0.7) {
        const size = 0.55 + roll(10) * 0.25;
        emit(DetailKind.TallGrass, wx + 0.25 + roll(11) * 0.5, wz + 0.25 + roll(12) * 0.5, [size, size * 0.75, size], roll(13) * 6, 0, size * 0.37);
    }
    const bloom = valueNoise(wx * 0.27 - 19, wz * 0.27 + 11);
    const color = Math.floor(valueNoise(wx * 0.11 + 5, wz * 0.11 - 8) * FLOWER_COLORS * 0.999);
    const clusters = bloom > 0.7 ? 2 : bloom > 0.58 || roll(82) < 0.08 ? 1 : 0;
    for (let i = 0; i < clusters; i++) {
        const size = 0.3 + roll(90 + i) * 0.14;
        // One cluster in five takes a neighboring color, so a drift is not a single flat color.
        const tint = roll(95 + i) < 0.2 ? (color + 1) % FLOWER_COLORS : color;
        emit(DetailKind.Flower, wx + 0.2 + roll(84 + i) * 0.6, wz + 0.2 + roll(86 + i) * 0.6, [size, size * 0.85, size], roll(88 + i) * 6, tint, size * 0.42);
    }
    if (lush < 0.4 && roll(14) < 0.025) {
        const size = 0.6 + roll(15) * 0.25;
        emit(DetailKind.Shrub, wx + 0.3 + roll(16) * 0.4, wz + 0.3 + roll(17) * 0.4, [size, size * 0.75, size], roll(18) * 6, Math.floor(roll(19) * 4), size * 0.37);
    }
}

/** Low, wide clumps that a ground cover patch packs in, at most. */
const COVER_CLUMPS = 4;

/**
 * Ground cover in patches: where a broad noise passes the biome's `cover` threshold, low clumps grow
 * close together and thicken toward the patch's middle; between patches the grass stays open.
 */
function coverPatch(wx: number, wz: number, roll: (salt: number) => number, emit: Emit, threshold: number) {
    const patch = valueNoise(wx * 0.42 - 11, wz * 0.42 + 23);
    if (patch < threshold) return;
    const clumps = Math.min(COVER_CLUMPS, 1 + Math.floor(((patch - threshold) / (1 - threshold)) * COVER_CLUMPS * 1.6));
    for (let i = 0; i < clumps; i++) {
        const size = 0.24 + roll(6 + i * 4) * 0.14;
        emit(DetailKind.Tuft, wx + roll(4 + i * 4), wz + roll(5 + i * 4), [size * 1.7, size * 0.6, size * 1.7], roll(7 + i * 4) * 6, 1 + Math.floor(roll(60 + i) * 2), size * 0.3);
    }
}

/** Boulders on rock ground: one stone per tile in varied sizes, often with a smaller one beside it. */
function dressRock({ wx, wz, roll, emit }: Tile) {
    const size = 0.7 + roll(16) * 0.55, tall = 0.55 + roll(17) * 0.35;
    emit(DetailKind.Boulder, wx + 0.35 + roll(18) * 0.3, wz + 0.35 + roll(19) * 0.3, [size, size * tall, size * 0.9], roll(20) * 6, Math.floor(roll(72) * 3), size * tall * 0.5 - 0.02);
    if (roll(21) < 0.5) {
        const small = 0.3 + roll(22) * 0.2;
        emit(DetailKind.Boulder, wx + roll(23), wz + roll(24), [small, small * 0.7, small], roll(25) * 6, Math.floor(roll(26) * 3), small * 0.33);
    }
}

/**
 * Worn stones and leaning grass where a path or stairs meets grass, so a road reads as worn in, not
 * painted on. A town lane is bordered with clipped shrubs and flowers instead; a country lane keeps a
 * strip of grass down its middle.
 */
function dressPathEdge({ wx, wz, roll, emit, sample, clear, lane }: Tile) {
    if (lane === "country") {
        // The strip runs along the lane: across the tile from the side where the lane continues.
        const alongX = [-1, 1].some((dx) => sample(wx + dx, wz)?.kind === Ground.Path);
        for (let i = 0; i < 3; i++) {
            const t = (i + 0.2 + roll(150 + i) * 0.6) / 3, size = 0.16 + roll(153 + i) * 0.08;
            const [x, z] = alongX ? [wx + t, wz + 0.5 + (roll(156 + i) - 0.5) * 0.1] : [wx + 0.5 + (roll(156 + i) - 0.5) * 0.1, wz + t];
            emit(DetailKind.Tuft, x, z, [size * 1.4, size * 0.7, size * 1.4], roll(159 + i) * 6, Math.floor(roll(162 + i) * 3), size * 0.3);
        }
    }
    for (const [dx, dz] of neighbors) {
        // The edge reaches onto the grass beside the path, so it stays off a house, a stall, a prop or a tree there.
        if (sample(wx + dx, wz + dz)?.kind !== Ground.Grass || !clear(wx + dx, wz + dz)) continue;
        const salt = 18 + (dx + 1) * 3 + (dz + 1) * 7;
        if (lane === "town") {
            lineBorder(wx, wz, dx, dz, salt, roll, emit);
            continue;
        }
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
            emit(DetailKind.Cobble, x, z, [size, size * 0.25, size * 0.7], roll(salt + 60 + i) * 6, Math.floor(roll(salt + 70 + i) * 3), 0.02);
        }
    }
}

/** Flower colors a town lane's border alternates, as flower shape variants. */
const BORDER_FLOWERS = [0, 3] as const;

/** A clipped shrub, then a flower cluster, along the grass side of a town lane's edge toward (dx, dz). */
function lineBorder(wx: number, wz: number, dx: number, dz: number, salt: number, roll: (salt: number) => number, emit: Emit) {
    for (let i = 0; i < 2; i++) {
        const t = 0.25 + i * 0.5 + (roll(salt + 90 + i) - 0.5) * 0.1, out = 1.12;
        const [x, z] = dx === 0 ? [wx + t, wz + (dz > 0 ? out : 1 - out)] : [wx + (dx > 0 ? out : 1 - out), wz + t];
        if ((wx + wz + i) % 2 === 0) emit(DetailKind.Bush, x, z, [0.42, 0.34, 0.42], roll(salt + 92 + i) * 6, 0, 0.16);
        else {
            const size = 0.32 + roll(salt + 94 + i) * 0.08;
            emit(DetailKind.Flower, x, z, [size, size * 0.85, size], roll(salt + 96 + i) * 6, BORDER_FLOWERS[(wx * 3 + wz) % 2]!, size * 0.42);
        }
    }
}

/** The chance that a bank of a water tile grows a willow, before the biome's `willow` share. */
const BANK_WILLOW = 0.2;

/**
 * Reeds, rushes and half-sunk stones gather at a bank; lily pads float on open water. Where the biome
 * grows willows, some stand rooted at a grassy bank's edge and hang over the water.
 */
function dressWater({ wx, wz, roll, emit, sample, biome }: Tile) {
    const banks = neighbors.filter(([dx, dz]) => {
        const kind = sample(wx + dx, wz + dz)?.kind;
        return kind === Ground.Grass || kind === Ground.Sand || kind === Ground.Path;
    });
    const surface = sample(wx, wz)!.level * LEVEL_RISE - WATER_DROP;
    for (const [dx, dz] of banks) {
        if (sample(wx + dx, wz + dz)?.kind === Ground.Grass && roll(140 + dx + dz * 2) < BANK_WILLOW * (biome.willow ?? 0)) {
            const tx = wx + 0.5 + dx * 0.4 + dz * (roll(141) - 0.5) * 0.5, tz = wz + 0.5 + dz * 0.4 + dx * (roll(141) - 0.5) * 0.5;
            // The trunk stands at the waterline, not down on the carved bed.
            plantWillow(emit, tx, tz, 1.9 + roll(142) * 0.6, roll(143), undefined, surface - groundHeight(sample, tx, tz));
        }
        const x = wx + 0.5 + dx * 0.36 + (roll(24) - 0.5) * 0.3, z = wz + 0.5 + dz * 0.36 + (roll(25) - 0.5) * 0.3;
        const ground = groundHeight(sample, x, z);
        if (roll(26 + dx + dz * 2) < 0.42) emit(DetailKind.Reed, x, z, [0.5, 0.75 + roll(31) * 0.35, 0.5], roll(27) * 6, 0, surface + 0.3 - ground);
        else if (roll(28 + dx + dz * 2) < 0.35) emit(DetailKind.TallGrass, x, z, [0.55, 0.5, 0.55], roll(29) * 6, 0, surface + 0.2 - ground);
        const salt = 120 + 4 * (dx + 2 * dz);
        const stones = roll(salt) < 0.44 ? 0 : 1 + Math.floor(roll(salt + 1) * 3);
        for (let i = 0; i < stones; i++) {
            const px = x + dz * (i - 1) * 0.17, pz = z + dx * (i - 1) * 0.17;
            const size = (0.25 + roll(salt + 2) * 0.24) * (1 - 0.25 * i);
            emit(DetailKind.Boulder, px, pz, [size, size * 0.66, size * 0.75], roll(30 + i) * 6, Math.floor(roll(73 + i) * 3), surface - groundHeight(sample, px, pz));
        }
    }
    if (roll(74) < (banks.length ? 0.18 : 0.25)) {
        const x = wx + 0.3 + roll(75) * 0.4, z = wz + 0.3 + roll(76) * 0.4, size = 0.3 + roll(77) * 0.2;
        emit(DetailKind.LilyPad, x, z, [size, size, size], roll(78) * 6, 0, surface + 0.012 - groundHeight(sample, x, z));
    }
}

/**
 * Scree at the foot of a cliff that rises from this tile: a stack of ledge stones against the face,
 * and on open grass a fern or tall grass in its shelter.
 */
function dressCliffFoot({ wx, wz, roll, emit, sample }: Tile, kind: GroundKind, open: boolean) {
    const here = sample(wx, wz);
    if (!here || kind === Ground.Water) return;
    for (const [dx, dz] of neighbors) {
        const up = sample(wx + dx, wz + dz);
        const salt = 32 + dx + dz * 3;
        if (!up || up.level <= here.level || roll(salt) > 0.5) continue;
        const along = (roll(salt + 40) - 0.5) * 0.6, size = 0.45 + roll(salt + 41) * 0.35;
        const x = wx + 0.5 + dx * 0.36 + dz * along, z = wz + 0.5 + dz * 0.36 + dx * along;
        emit(DetailKind.Ledge, x, z, [size * 1.3, size * 0.7, size], Math.atan2(dz, dx) + (roll(salt + 42) - 0.5) * 0.6, Math.floor(roll(salt + 43) * 2), size * 0.35);
        if (!open || kind !== Ground.Grass || roll(salt + 44) > 0.45) continue;
        const px = x - dz * 0.35 - dx * 0.12, pz = z - dx * 0.35 - dz * 0.12;
        if (roll(salt + 45) < 0.5) emit(DetailKind.Fern, px, pz, [0.6, 0.4, 0.6], roll(salt + 46) * 6, 0, 0.2);
        else emit(DetailKind.TallGrass, px, pz, [0.55, 0.45, 0.55], roll(salt + 46) * 6, 0, 0.2);
    }
}

/**
 * Dress one tile from its ground kind and its neighbors. `open` is false where props or blocked ground keep grass away.
 * `clear` tells which neighbors are open ground. `lane` styles a path tile.
 */
export function dressTile(kind: GroundKind, biome: Biome, wx: number, wz: number, seed: number, sample: TileSampler, emit: Emit, open: boolean, clear: ClearAt, lane?: LaneStyle) {
    const roll = (salt: number) => hash01(seed, wx, wz, salt);
    const tile: Tile = { wx, wz, roll, emit, sample, biome, clear, ...(lane && { lane }) };
    if (kind === Ground.Grass && open) dressMeadow(tile);
    else if (kind === Ground.Thicket) {
        // Thicket is forest: a tall dark tree on most tiles, with undergrowth between the trunks.
        if (roll(12) < 0.72) plantTree(emit, biome, wx + 0.2 + roll(13) * 0.6, wz + 0.2 + roll(14) * 0.6, 2 + roll(15) * 1.1, FOREST_CROWN + Math.floor(roll(16) * FOREST_CROWNS), roll(17),
            undefined, { wet: nearWater(sample, wx, wz) });
        emit(DetailKind.Bush, wx + 0.2 + roll(64) * 0.6, wz + 0.2 + roll(65) * 0.6, [0.8, 0.6, 0.8], roll(66) * 6, 2, 0.28);
        if (roll(67) < 0.45) emit(DetailKind.Fern, wx + roll(68), wz + roll(69), [0.65, 0.42, 0.65], roll(70) * 6, 0, 0.2);
    } else if (kind === Ground.Briar) {
        for (let i = 0; i < 2; i++) emit(DetailKind.Bush, wx + 0.25 + roll(12 + i) * 0.5, wz + 0.25 + roll(14 + i) * 0.5, [0.75, 0.55, 0.75], roll(71 + i) * 6, 1, 0.26);
    } else if (kind === Ground.Rock) dressRock(tile);
    else if (kind === Ground.Path || kind === Ground.Stairs) dressPathEdge(tile);
    else if (kind === Ground.Bridge || kind === Ground.Deck) {
        // A bridge runs between its banks, so its rails stand on the sides that face water.
        const wet = neighbors.filter(([dx, dz]) => { const n = sample(wx + dx, wz + dz); return n !== undefined && isSink(n.kind); });
        const alongX = wet.some(([, dz]) => dz !== 0) || wet.length === 0;
        const rails = wet.map(([dx, dz]) => alongX ? dz : dx).filter((side) => side !== 0);
        layDeck(emit, sample, wx, wz, alongX ? 0 : QUARTER, sample(wx, wz)!.level * LEVEL_RISE, rails);
    } else if (kind === Ground.Water) dressWater(tile);
    dressCliffFoot(tile, kind, open);
}
