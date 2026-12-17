import type { Biome } from "./biomes";
import { DetailKind, type Emit } from "./detail-kinds";

/** Crown looks for meadow trees and for forest trees, as indices into the crown's looks. */
export const MEADOW_CROWNS = 5, FOREST_CROWN = 5, FOREST_CROWNS = 3;
/** The russet meadow crown, kept rare, and the count of green pine looks, and the snowy canopy look after the green ones. */
export const RUSSET_CROWN = 4, RUSSET_SHARE = 0.07, SNOW_CANOPY = 3;
const PINE_LOOKS = 3;

/**
 * Tree proportions as shares of the tree's height: the trunk's girth, where the crown's middle sits,
 * and how tall the crown is. The crown starts low enough to rest on the trunk's limbs.
 */
const GIRTH = 0.045, CROWN_MIDDLE = 0.64, CROWN_HEIGHT = 0.68;

/**
 * One tree: a trunk and a crown, or a trunk and a conifer. `look` picks the crown color; every
 * eighth broadleaf trunk is a pale birch. `roll` in 0–1 varies the shape.
 */
export function plantTree(emit: Emit, biome: Biome, wx: number, wz: number, height: number, look: number, roll: number, tree?: number) {
    const girth = 0.12 + height * GIRTH;
    // The pine roll reuses `roll` at another scale, so a tree keeps its kind when the district reloads.
    if ((roll * 7.31) % 1 < biome.pine) {
        const wide = height * (0.46 + ((roll * 3.7) % 1) * 0.14);
        emit(DetailKind.TreeTrunk, wx, wz, [girth * 0.8, height * 0.3, girth * 0.8], roll * 6, 2, height * 0.15, tree);
        emit(biome.frosted ? DetailKind.SnowPine : DetailKind.Pine, wx, wz, [wide, height * 1.05, wide], roll * 6, biome.frosted ? 0 : Math.floor(roll * PINE_LOOKS), height * 0.68, tree);
        return;
    }
    const trunk = roll < 0.12 ? 1 : look >= FOREST_CROWN ? 2 : 0;
    emit(DetailKind.TreeTrunk, wx, wz, [girth, height * 0.5, girth], roll * 6, trunk, height * 0.25, tree);
    const spread = height * (0.6 + roll * 0.3);
    emit(DetailKind.TreeCrown, wx, wz, [spread, height * (CROWN_HEIGHT - roll * 0.14), spread * (0.88 + ((roll * 5.3) % 1) * 0.2)], roll * 6, look,
        height * CROWN_MIDDLE, tree);
}
