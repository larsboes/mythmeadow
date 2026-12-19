import type { Biome } from "./biomes";
import { DetailKind, type Emit } from "./detail-kinds";
import { ORCHARD_FORMS } from "./tree-shapes";
import { isSink, type TileSampler } from "./terrain-mesh";

/** Crown looks for meadow trees and for forest trees, as indices into the crown's looks. */
const MEADOW_CROWNS = 5;
export const FOREST_CROWN = 5, FOREST_CROWNS = 3;
/** The russet meadow crown, kept rare, and the count of green pine looks, and the snowy canopy look after the green ones. */
const RUSSET_CROWN = 4, RUSSET_SHARE = 0.07;
export const SNOW_CANOPY = 3;
const PINE_LOOKS = 3;

/**
 * Tree proportions as shares of the tree's height: the trunk's girth, where the crown's middle sits,
 * and how tall the crown is. The crown starts low enough to rest on the trunk's limbs.
 */
const GIRTH = 0.045, CROWN_MIDDLE = 0.64, CROWN_HEIGHT = 0.68;

/** Where a tree grows: `wet` within reach of water, `tended` among a district's authored trees rather than wild forest. */
type TreeSite = { readonly wet?: boolean; readonly tended?: boolean };

/** A birch's crown is this share as wide as another tree's, and this much taller. */
const BIRCH_SPREAD = 0.55, BIRCH_TALL = 1.15;
/** The crown looks a birch takes: a light green, or a yellow where the district runs to autumn tones. */
const BIRCH_LOOKS = [1, 3] as const;

/**
 * One tree: a trunk and a crown, or a trunk and a conifer. The biome picks the species: a conifer, a
 * weeping willow at the water, a fruit tree among tended trees, a slender birch, or a broadleaf whose
 * crown takes `look`. Each species reads `roll` at its own scale, so the picks stay apart and a tree
 * keeps its species when the district reloads.
 */
export function plantTree(emit: Emit, biome: Biome, wx: number, wz: number, height: number, look: number, roll: number, tree?: number, site: TreeSite = {}) {
    const girth = 0.12 + height * GIRTH;
    const pick = (scale: number) => (roll * scale) % 1;
    if (pick(7.31) < biome.pine) {
        const wide = height * (0.46 + pick(3.7) * 0.14);
        emit(DetailKind.TreeTrunk, wx, wz, [girth * 0.8, height * 0.3, girth * 0.8], roll * 6, 2, height * 0.15, tree);
        emit(biome.frosted ? DetailKind.SnowPine : DetailKind.Pine, wx, wz, [wide, height * 1.05, wide], roll * 6, biome.frosted ? 0 : Math.floor(roll * PINE_LOOKS), height * 0.68, tree);
        return;
    }
    if (site.wet && pick(5.17) < (biome.willow ?? 0)) {
        plantWillow(emit, wx, wz, height, roll, tree);
        return;
    }
    if (site.tended && pick(9.13) < (biome.orchard ?? 0)) {
        // A fruit tree is short, with a wide pruned crown low on its trunk.
        const low = height * 0.72, spread = low * (0.95 + pick(2.9) * 0.2);
        emit(DetailKind.TreeTrunk, wx, wz, [girth * 0.9, low * 0.42, girth * 0.9], roll * 6, 0, low * 0.21, tree);
        emit(DetailKind.Orchard, wx, wz, [spread, low * 0.6, spread], roll * 6, Math.floor(pick(6.7) * ORCHARD_FORMS), low * 0.6, tree);
        return;
    }
    const birch = pick(11.7) < (biome.birch ?? DEFAULT_BIRCH);
    const trunk = birch ? 1 : look >= FOREST_CROWN && look < FOREST_CROWN + FOREST_CROWNS ? 2 : 0;
    emit(DetailKind.TreeTrunk, wx, wz, [girth * (birch ? 0.75 : 1), height * 0.5, girth * (birch ? 0.75 : 1)], roll * 6, trunk, height * 0.25, tree);
    const spread = height * (0.6 + roll * 0.3) * (birch ? BIRCH_SPREAD : 1);
    const crown = birch ? BIRCH_LOOKS[biome.crowns?.includes(BIRCH_LOOKS[1]) && pick(3.3) < 0.5 ? 1 : 0] : look;
    emit(DetailKind.TreeCrown, wx, wz, [spread, height * (CROWN_HEIGHT - roll * 0.14) * (birch ? BIRCH_TALL : 1), spread * (0.88 + pick(5.3) * 0.2)], roll * 6, crown,
        height * CROWN_MIDDLE, tree);
}

/** A weeping willow: a stout trunk under a wide dome whose strands hang almost to the ground. */
export function plantWillow(emit: Emit, wx: number, wz: number, height: number, roll: number, tree?: number, lift = 0) {
    const girth = 0.12 + height * GIRTH, spread = height * (0.7 + ((roll * 2.3) % 1) * 0.2);
    emit(DetailKind.TreeTrunk, wx, wz, [girth * 1.1, height * 0.5, girth * 1.1], roll * 6, 0, lift + height * 0.25, tree);
    emit(DetailKind.Willow, wx, wz, [spread, height * 0.72, spread], roll * 6, Math.floor(((roll * 4.1) % 1) * 2), lift + height * 0.66, tree);
}

/** The share of broadleaf trees that are birches where the biome does not say. */
const DEFAULT_BIRCH = 0.12;

/** The crown look of an authored meadow tree: one of the biome's `crowns`, or a common green with a rare russet one. */
export function meadowCrown(biome: Biome, roll: number) {
    if (biome.crowns) return biome.crowns[Math.floor(roll * biome.crowns.length)]!;
    return roll < RUSSET_SHARE ? RUSSET_CROWN : Math.floor(roll * (MEADOW_CROWNS - 1));
}

/** A tree this many tiles from water or closer counts as growing at the water. */
const WATER_REACH = 2;

/** True when water lies within `WATER_REACH` tiles of world point (x, z). */
export function nearWater(sample: TileSampler, x: number, z: number) {
    for (let dz = -WATER_REACH; dz <= WATER_REACH; dz++) {
        for (let dx = -WATER_REACH; dx <= WATER_REACH; dx++) {
            const tile = sample(Math.floor(x) + dx, Math.floor(z) + dz);
            if (tile && isSink(tile.kind)) return true;
        }
    }
    return false;
}
