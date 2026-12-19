import { Zone } from "../../domain/map";
import { Ground, groundTraits } from "../../domain/terrain/ground";
import type { Region } from "../../domain/terrain/region";
import { courtOutline } from "../../domain/willowbank";
import { LEVEL_HEIGHT } from "./scene-state";
import { groundHeight } from "./ground-mesh";
import { LEVEL_RISE, type TileSampler, WATER_DROP } from "./terrain-mesh";
import { type Biome, biomeOf } from "./biomes";
import { CANOPY, nearestDistrict, ownerOf, VERGE } from "./verge";
import { DetailKind, type DetailInstance, detailLimit, type Emit, groundClutter, hash01 } from "./detail-kinds";
import { BED_TOP, type ClearAt, dressTile, layDeck, QUARTER } from "./detail-tiles";
import { fencedLane, gardenBeds, laneStyle, trailNear } from "./district-dress";
import { FOREST_CROWN, FOREST_CROWNS, meadowCrown, nearWater, plantTree, SNOW_CANOPY } from "./detail-trees";
import { arrivalFeet, clearArrivalForeground } from "./clear-view";

export { BED_TOP, DECK_TOP } from "./detail-tiles";
export { DetailKind, detailBudget, detailLimit, type DetailInstance, hash01 } from "./detail-kinds";

/**
 * Small rule-based generators that dress a district with placed detail, in the spirit of the
 * [3D world plan](../../../docs/project/design/world-3d.md): coarse authored
 * input (terrain rows, trees, features) in, many small placed pieces out. Every rule is deterministic
 * for one region, so co-op players and repeated visits see the same valley.
 */

/** Authored tree sizes are lift units (`LEVEL_HEIGHT` per level). Terrace height sets the ratio to world units. */
const PIXELS_PER_UNIT = LEVEL_HEIGHT / LEVEL_RISE;

/**
 * Place every detail instance for one district. `keepClear` names district tiles where a prop stands,
 * so no grass or flowers grow through it. Ground the region blocks, such as a house, stays clear too.
 * No wild tree stands in the first view's foreground where a player appears (`clear-view.ts`).
 */
export function districtDetail(region: Region, sample: TileSampler, keepClear: (x: number, z: number) => boolean = () => false): DetailInstance[] {
    const out: DetailInstance[] = [];
    const counts = new Map<DetailKind, number>();
    const [ox, oz] = region.origin;
    const emit: Emit = (kind, x, z, scale, yaw = 0, variant = 0, lift = 0, tree) => {
        if (groundClutter.has(kind) && walkedOn(Math.floor(x), Math.floor(z))) return;
        const count = counts.get(kind) ?? 0;
        if (count >= detailLimit(kind, region.size)) return;
        counts.set(kind, count + 1);
        out.push({ kind, x, y: groundHeight(sample, x, z) + lift, z, scale, yaw, variant, ...(tree !== undefined && { tree }) });
    };
    /** A route tile (path, stairs, bridge or deck) or the arrival tile, in world tiles. */
    const walkedOn = (wx: number, wz: number) => {
        const tile = sample(wx, wz);
        return (tile !== undefined && groundTraits[tile.kind].route) || (wx === ox + region.arrival[0] && wz === oz + region.arrival[1]);
    };
    /** Open ground at world tile (wx, wz): walkable with no prop on it, or another district's ground, which this district does not furnish. */
    const clear: ClearAt = (wx, wz) => !region.terrain.inside(wx - ox, wz - oz) || (region.isWalkable(wx - ox, wz - oz) && !keepClear(wx - ox, wz - oz));
    const seed = region.terrain.size * 7919 + ox * 31 + oz;
    const zone = ownerOf(ox, oz);
    const biome = biomeOf(zone);
    placeTrees(region, biome, sample, emit);
    placeFeatures(region, emit, seed);
    placeSpans(region, sample, emit);
    placeFalls(region, sample, emit);
    const court = pavedCourts[zone ?? -1];
    if (court) layCourt(court, ox, oz, seed, emit);
    if (zone !== undefined) edgeBeds(gardenBeds(zone), ox, oz, seed, emit, clear);
    for (let z = 0; z < region.size; z++) {
        for (let x = 0; x < region.size; x++) {
            const kind = region.terrain.kind(x, z);
            if (kind === undefined) continue;
            if (kind === Ground.Path && zone !== undefined && fencedLane(zone, ox + x, oz + z)) {
                fenceLane(region, x, z, seed, emit, clear);
            }
            // No grass grows through a paved court.
            const open = kind !== Ground.Grass || (region.isWalkable(x, z) && !keepClear(x, z) && !(court && inside(court, x, z)));
            dressTile(kind, biome, ox + x, oz + z, seed, sample, emit, open, clear, zone === undefined ? undefined : laneStyle(zone, ox + x, oz + z));
        }
    }
    plantVerge(region, biome, seed, sample, emit);
    return clearArrivalForeground(out, arrivalFeet((x, z) => groundHeight(sample, x, z)));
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

/** Flat worn stones in rows inside a court's outline, with a few gaps. */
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

/** A short run on one side of each straight stretch, leaving junctions and district seams open. */
const FENCE_RUN = 3, FENCE_PERIOD = 7;

function fenceLane(region: Region, x: number, z: number, seed: number, emit: Emit, clear: ClearAt) {
    const path = (dx: number, dz: number) => region.terrain.kind(x + dx, z + dz) === Ground.Path;
    const alongX = path(-1, 0) && path(1, 0);
    if (!alongX && !(path(0, -1) && path(0, 1))) return;
    const [across, along] = alongX ? [z, x] : [x, z];
    if (across < 2 || across >= region.size - 2 || along % FENCE_PERIOD >= FENCE_RUN) return;
    const side = hash01(seed, across, Math.floor(along / FENCE_PERIOD), 177) < 0.5 ? -1 : 1;
    const [dx, dz] = alongX ? [0, side] : [side, 0];
    const grass = (sign: number) => region.terrain.kind(x + sign * dx, z + sign * dz) === Ground.Grass;
    if (!grass(1) || !grass(-1)) return;
    const wx = region.origin[0] + x, wz = region.origin[1] + z;
    if (clear(wx + dx, wz + dz)) fenceEdge(wx, wz, dx, dz, emit, 0.55);
}

/** Follow the timber bed rim or the grass beside the lane. Leave the cottage trails open. */
function fenceEdge(wx: number, wz: number, dx: number, dz: number, emit: Emit, offset: number, lift = 0) {
    if (trailNear(wx + dx, wz + dz)) return;
    emit(DetailKind.Fence, wx + 0.5 + dx * offset, wz + 0.5 + dz * offset, [1, 1, 1], dx ? QUARTER : 0, 0, lift);
}

/** Edging stones per bed side, and how far outside the bed they sit, in tiles. */
const EDGING_STONES = 5, EDGING_OUT = 0.07;

/**
 * Stone edging around a district's garden beds: a row of small set stones along every bed side that
 * faces open ground, with a low flower at some corners. A side that faces another bed, water, the
 * crop or a prop stays bare, since the stones sit just past the bed's edge.
 */
function edgeBeds(beds: readonly (readonly [number, number])[], ox: number, oz: number, seed: number, emit: Emit, clear: ClearAt) {
    const isBed = (x: number, z: number) => beds.some(([bx, bz]) => bx === x && bz === z);
    for (const [x, z] of beds) {
        for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
            if (isBed(x + dx, z + dz) || !clear(ox + x + dx, oz + z + dz)) continue;
            fenceEdge(ox + x, oz + z, dx, dz, emit, 0.43, BED_TOP);
            const edge = 0.5 + (0.5 + EDGING_OUT) * (dx || dz);
            for (let i = 0; i < EDGING_STONES; i++) {
                const roll = (salt: number) => hash01(seed, (x + ox) * 4 + dx + 2, (z + oz) * 4 + dz + 2, salt + i * 7);
                const t = (i + 0.5) / EDGING_STONES + (roll(1) - 0.5) * 0.04, size = 0.13 + roll(2) * 0.05;
                const [px, pz] = dx === 0 ? [x + t, z + edge] : [x + edge, z + t];
                emit(DetailKind.Cobble, ox + px, oz + pz, [size, size * 0.55, size * 0.8], (dx === 0 ? 0 : Math.PI / 2) + (roll(3) - 0.5) * 0.4, Math.floor(roll(4) * 3), 0.03);
            }
            const roll = (salt: number) => hash01(seed, x + ox, z + oz, salt + dx * 5 + dz * 11);
            if (roll(40) < 0.5) {
                const [px, pz] = dx === 0 ? [x + 0.05 + roll(41) * 0.9, z + edge + dz * 0.14] : [x + edge + dx * 0.14, z + 0.05 + roll(41) * 0.9];
                emit(DetailKind.Flower, ox + px, oz + pz, [0.28, 0.24, 0.28], roll(42) * 6, Math.floor(roll(43) * 5), 0.12);
            }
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
function plantVerge(region: Region, biome: Biome, seed: number, sample: TileSampler, emit: Emit) {
    const [ox, oz] = region.origin;
    const zone = ownerOf(ox, oz), reach = VERGE + CANOPY;
    for (let z = oz - reach; z < oz + region.size + reach; z++) {
        for (let x = ox - reach; x < ox + region.size + reach; x++) {
            const near = nearestDistrict(x, z);
            if (!near || near.zone !== zone) continue;
            const roll = (salt: number) => hash01(seed, x, z, salt);
            if (near.distance <= VERGE && roll(80) < 0.78) {
                plantTree(emit, biome, x + 0.2 + roll(81) * 0.6, z + 0.2 + roll(82) * 0.6, 2.1 + roll(83) * 1.3, FOREST_CROWN + Math.floor(roll(84) * FOREST_CROWNS), roll(85),
                    undefined, { wet: nearWater(sample, x, z) });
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

function placeTrees(region: Region, biome: Biome, sample: TileSampler, emit: Emit) {
    const [ox, oz] = region.origin;
    for (const [index, [x, z, size]] of region.trees.entries()) {
        // Tree positions are continuous tile coordinates. `size` is the authored height in lift units.
        const height = (size / PIXELS_PER_UNIT) * TREE_SCALE;
        const roll = hash01(size, Math.floor(x * 10), Math.floor(z * 10), 1);
        const wet = nearWater(sample, ox + x, oz + z);
        plantTree(emit, biome, ox + x, oz + z, height, meadowCrown(biome, roll), hash01(size, Math.floor(x * 10), Math.floor(z * 10), 2), index, { wet, tended: true });
    }
    for (const [x, z] of region.bushes) emit(DetailKind.Bush, ox + x + 0.5, oz + z + 0.5, [0.8, 0.6, 0.8], x + z, Math.floor(x + z) % 3, 0.28);
}

/** A meadow tree stands this much taller than its authored size. */
const TREE_SCALE = 1.4;

function placeFeatures(region: Region, emit: Emit, seed: number) {
    const [ox, oz] = region.origin;
    for (const { kind, tile: [x, z], variant } of region.features) {
        const wx = ox + x + 0.5, wz = oz + z + 0.5;
        const roll = (salt: number) => hash01(seed, wx, wz, salt);
        const yaw = roll(2) * Math.PI * 2;
        if (kind === "boulder") emit(DetailKind.Boulder, wx, wz, [0.85, 0.6, 0.75], yaw, variant % 3, 0.27);
        else if (kind === "log") emit(DetailKind.Log, wx, wz, [1.1, 0.24, 0.24], yaw, 0, 0.12);
        else if (kind === "stump") emit(DetailKind.Stump, wx, wz, [0.32, 0.3, 0.32], yaw, 0, 0.15);
        else if (kind === "fern") {
            for (let i = 0; i < 2; i++) emit(DetailKind.Fern, wx + (roll(10 + i) - 0.5) * 0.6, wz + (roll(20 + i) - 0.5) * 0.6, [0.7, 0.45, 0.7], yaw + i * 2, i % 2, 0.22);
            emit(DetailKind.TallGrass, wx + (roll(12) - 0.5) * 0.6, wz + (roll(22) - 0.5) * 0.6, [0.5, 0.45, 0.5], yaw, 0, 0.22);
        } else if (kind === "wildflowers") {
            // One color per patch: a meadow drift reads as color fields, not confetti.
            const color = Math.floor(roll(29) * 5);
            for (let i = 0; i < 4; i++) {
                const size = 0.34 + roll(50 + i) * 0.12;
                emit(DetailKind.Flower, wx + (roll(30 + i) - 0.5) * 1.3, wz + (roll(40 + i) - 0.5) * 1.3, [size, size * 0.8, size], roll(60 + i) * 6, i === 3 ? (color + 2) % 5 : color, size * 0.4);
            }
        }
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

/**
 * Waterfalls where a pool spills over a drop: a falling sheet on the edge, foam where it lands, and a
 * wet stone at each end of a run of falls.
 */
function placeFalls(region: Region, sample: TileSampler, emit: Emit) {
    const [ox, oz] = region.origin;
    const falls = new Set(region.falls.map(({ tile: [x, z], toward: [dx, dz] }) => `${x},${z},${dx},${dz}`));
    for (const { tile: [x, z], toward: [dx, dz], drop } of region.falls) {
        const wx = ox + x, wz = oz + z;
        const top = sample(wx, wz)!.level * LEVEL_RISE - WATER_DROP, bottom = top - drop * LEVEL_RISE;
        const ex = wx + 0.5 + dx * 0.5, ez = wz + 0.5 + dz * 0.5, yaw = Math.atan2(dx, dz);
        const at = (along: number, out: number, y: number) => {
            const px = ex + dz * along + dx * out, pz = ez + dx * along + dz * out;
            return [px, pz, y - groundHeight(sample, px, pz)] as const;
        };
        const roll = (salt: number) => hash01(x, z, dx * 3 + dz, salt);
        const [fx, fz, fy] = at(0, 0, top);
        emit(DetailKind.Fall, fx, fz, [1.04, top - bottom + 0.06, 1], yaw, 0, fy);
        const [px, pz, py] = at((roll(1) - 0.5) * 0.2, 0.32, bottom);
        emit(DetailKind.Foam, px, pz, [1.15, 1, 0.9], yaw, 0, py);
        // A run of falls side by side reads as one wide fall; stones close its ends.
        for (const side of [-1, 1]) {
            if (falls.has(`${x + dz * side},${z + dx * side},${dx},${dz}`)) continue;
            const size = 0.42 + roll(2 + side) * 0.18;
            const [sx, sz, sy] = at(side * 0.52, 0.3, bottom);
            emit(DetailKind.Boulder, sx, sz, [size, size * 0.8, size], roll(4 + side) * 6, 1, sy + size * 0.2);
        }
    }
}
