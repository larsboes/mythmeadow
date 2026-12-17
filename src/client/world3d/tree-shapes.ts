import { hash01 } from "./detail-kinds";
import { type Point, ShapeBuilder, type ShadedShape } from "./shape-builder";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/**
 * Crown forms, one per shape variant: how tall the crown is against its width, how far its clusters
 * reach out, how many sit around the core, and how far the whole mass leans. The forms differ in
 * silhouette, so a meadow of trees reads as several kinds, not one blob repeated.
 */
const crownForms = [
    { tall: 0.95, reach: 0.3, ring: 6, lean: 0.02 },
    { tall: 0.72, reach: 0.36, ring: 7, lean: 0.04 },
    { tall: 1.35, reach: 0.22, ring: 5, lean: 0.01 },
    { tall: 1.05, reach: 0.32, ring: 6, lean: 0.07 },
    { tall: 0.85, reach: 0.34, ring: 8, lean: 0.03 },
    { tall: 1.2, reach: 0.27, ring: 6, lean: 0.05 },
] as const;
export const CROWN_FORMS = crownForms.length;

/** Leaf tints over the crown's look: shaded clusters below, sunlit ones on top. */
const CROWN_SHADE = "#c3cfb4", CROWN_SUN = "#fff7d6";

/**
 * A deciduous crown about one unit across, centered on the origin: a core with clusters of leaves
 * around it and a cap on top. Each cluster has a flatter underside, so the crown sits on its limbs
 * like a cloud. The normals are rounded toward the middle, so the mass takes light as one volume.
 */
export function crown(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const { tall, reach, ring, lean } = crownForms[variant % CROWN_FORMS]!;
    const roll = (i: number, salt: number) => hash01(variant, i, salt, 9);
    shape.lobe([0, 0, 0], [0.34, 0.32 * tall, 0.34], variant * 31, 0.08, 2, CROWN_SHADE);
    for (let i = 0; i < ring; i++) {
        const angle = (i / ring) * Math.PI * 2 + roll(i, 1) * 0.7;
        const out = reach + roll(i, 2) * 0.08, r = 0.19 + roll(i, 3) * 0.08;
        const y = (-0.12 + roll(i, 4) * 0.22) * tall;
        shape.lobe([Math.sin(angle) * out + lean, y, Math.cos(angle) * out], [r, r * 0.78 * Math.sqrt(tall), r], variant * 31 + i, 0.1, 1, y > 0 ? CROWN_SUN : CROWN_SHADE);
    }
    const caps = 2 + (variant % 2);
    for (let i = 0; i < caps; i++) {
        const angle = (i / caps) * Math.PI * 2 + variant * 1.7;
        const r = 0.2 + roll(i, 5) * 0.06;
        shape.lobe([Math.sin(angle) * 0.13 + lean * 2, 0.24 * tall, Math.cos(angle) * 0.13], [r, r * 0.85 * Math.sqrt(tall), r], variant * 7 + i, 0.1, 1, CROWN_SUN);
    }
    shape.roundNormals([0, -0.3 * tall, 0], 0.7);
    return shape.build(0.5);
}

/** Strands that hang from a willow's dome, and how far below the dome's middle they reach. */
const WILLOW_STRANDS = 18, WILLOW_FALL = 0.95;
const WILLOW_SHADE = "#b9c9a6", WILLOW_TIP = "#eef3c8";

/**
 * A weeping willow's crown, about one unit across, centered on the origin: a low dome with strands
 * of leaves that arch out over its rim and hang almost to the ground. The strands are two-sided
 * ribbons, so the curtain reads from every side.
 */
export function willow(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const roll = (i: number, salt: number) => hash01(variant, i, salt, 33);
    shape.lobe([0, 0.08, 0], [0.4, 0.24, 0.4], variant * 17, 0.12, 1, WILLOW_SHADE);
    for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + variant;
        shape.lobe([Math.sin(a) * 0.16, 0.22, Math.cos(a) * 0.16], [0.22, 0.14, 0.22], variant * 17 + i, 0.12, 1, CROWN_SUN);
    }
    shape.roundNormals([0, -0.2, 0], 0.6);
    for (let i = 0; i < WILLOW_STRANDS; i++) {
        const a = (i / WILLOW_STRANDS) * Math.PI * 2 + roll(i, 1) * 0.3;
        const [sx, sz] = [Math.sin(a), Math.cos(a)];
        const reach = 0.36 + roll(i, 2) * 0.08, fall = WILLOW_FALL * (0.7 + roll(i, 3) * 0.3);
        const ring = (out: number, y: number): Point => [sx * out, y, sz * out];
        const spine = [ring(reach * 0.85, 0.12), ring(reach + 0.06, -0.02), ring(reach + 0.1, -fall * 0.5), ring(reach + 0.11, -fall)];
        shape.ribbon(spine, [0.16, 0.15, 0.12, 0.04], [sz, 0, -sx], [WILLOW_SHADE, WILLOW_SHADE, WILLOW_TIP]);
    }
    return shape.build(0.5);
}

/** The colors of an orchard crown's leaves, and of its fruit or blossom per variant: red apples, yellow pears, pink blossom. */
const ORCHARD_LEAF = ["#5f8f3f", "#98bd57"] as const;
const ORCHARD_FRUIT = [
    { hex: "#c63c32", count: 12, size: 0.075 },
    { hex: "#e2bd45", count: 11, size: 0.08 },
    { hex: "#f4c9d4", count: 22, size: 0.095 },
] as const;
export const ORCHARD_FORMS = ORCHARD_FRUIT.length;

/**
 * A pruned orchard crown, wider than tall, about one unit across: clusters of leaves with fruit or
 * blossom on its outer side. It carries its own colors and draws with a white material.
 */
export function orchardCrown(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const roll = (i: number, salt: number) => hash01(variant, i, salt, 37);
    const fruit = ORCHARD_FRUIT[variant % ORCHARD_FORMS]!;
    shape.lobe([0, 0, 0], [0.36, 0.24, 0.36], variant * 19, 0.08, 1, ORCHARD_LEAF[0]);
    for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + roll(i, 1) * 0.6, out = 0.27 + roll(i, 2) * 0.06, y = -0.06 + roll(i, 3) * 0.14;
        shape.lobe([Math.sin(a) * out, y, Math.cos(a) * out], [0.2, 0.15, 0.2], variant * 19 + i, 0.1, 1, ORCHARD_LEAF[y > 0 ? 1 : 0]);
    }
    shape.lobe([0, 0.17, 0], [0.26, 0.14, 0.26], variant * 19 + 9, 0.1, 1, ORCHARD_LEAF[1]);
    shape.roundNormals([0, -0.2, 0], 0.7);
    for (let i = 0; i < fruit.count; i++) {
        // On the crown's outer surface, more on its sides and top than underneath.
        const a = roll(i, 4) * Math.PI * 2, rise = roll(i, 5) * 1.4 - 0.5;
        const out = 0.47 * Math.cos(rise * 0.9), y = 0.3 * Math.sin(rise * 0.9) - 0.02;
        shape.lobe([Math.sin(a) * out, y, Math.cos(a) * out], [fruit.size, fruit.size, fruit.size], i, 0, 0, fruit.hex);
    }
    return shape.build(0.55);
}

/** Tiers of a conifer, from the widest at the foot to the tip, and the tips around each tier. */
const PINE_TIERS = 5, PINE_TIPS = 8;
const PINE_GREEN = "#4c7358", PINE_SNOW = "#f1f5f6";

/**
 * A conifer, one unit tall and wide, centered on the origin: stacked tiers whose skirts end in
 * drooping tips, each turned against the one below. A snowy one carries its own colors: snow caps the
 * upper part of every tier and the green shows at the tips.
 */
export function pine(variant: number, snowy = false): ShadedShape {
    const shape = new ShapeBuilder();
    for (let tier = 0; tier < PINE_TIERS; tier++) {
        const rise = tier / PINE_TIERS;
        const radius = (0.5 - rise * 0.38) * (0.92 + hash01(variant, tier, 1, 21) * 0.16);
        const lean: [number, number] = [(hash01(variant, tier, 2, 21) - 0.5) * 0.04, (hash01(variant, tier, 3, 21) - 0.5) * 0.04];
        const height = tier === PINE_TIERS - 1 ? 0.36 : 0.3, foot = -0.44 + rise * 0.8;
        shape.skirt(foot, height, radius, PINE_TIPS - (tier >> 1), variant * 13 + tier, snowy ? { hex: PINE_GREEN, cap: PINE_SNOW, capShare: 0.6, lean } : { lean });
    }
    return shape.build(0.5);
}

/** A conifer under snow. */
export const snowPine = (variant: number) => pine(variant, true);

/** Bark tint toward the roots, so a trunk darkens where it meets the ground. */
const ROOT_TINT = "#b9b2a8";

/**
 * A unit-height trunk on y = -0.5: a flared foot with roots, a gently bending bole, and two or
 * three limbs that fork up past the top into the crown, so the crown rests on branches and not on a
 * stick. The limbs stay within the crown of a meadow tree and inside the lowest tier of a conifer.
 */
export function trunk(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const roll = (i: number, salt: number) => hash01(variant, i, salt, 51);
    const bend: [number, number] = [(roll(0, 1) - 0.5) * 0.3, (roll(0, 2) - 0.5) * 0.3];
    shape.trunk(0.12, 0.62, 0.46, 8, ROOT_TINT, [0, -0.5, 0]);
    shape.trunk(0.88, 0.46, 0.3, 8, undefined, [0, -0.38, 0], bend);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + roll(i, 3);
        const [sx, sz] = [Math.sin(a), Math.cos(a)];
        // A root is a wedge from the trunk's side down to the ground outside it.
        const [px, pz] = [-sz * 0.13, sx * 0.13];
        const outer: Point = [sx * 0.8, -0.5, sz * 0.8], top: Point = [sx * 0.4, -0.22, sz * 0.4];
        const left: Point = [sx * 0.35 + px, -0.5, sz * 0.35 + pz], right: Point = [sx * 0.35 - px, -0.5, sz * 0.35 - pz];
        const middle: Point = [sx * 0.45, -0.45, sz * 0.45];
        shape.facet([outer, left, top], middle, ROOT_TINT);
        shape.facet([outer, top, right], middle, ROOT_TINT);
    }
    const limbs = 2 + (variant % 2);
    for (let i = 0; i < limbs; i++) {
        const a = (i / limbs) * Math.PI * 2 + roll(i, 4) * 1.2;
        const out = 0.55 + roll(i, 5) * 0.4, from = 0.15 + roll(i, 6) * 0.15;
        shape.trunk(0.62 - from, 0.2, 0.08, 5, undefined, [bend[0] * (from + 0.38), from, bend[1] * (from + 0.38)], [Math.sin(a) * out, Math.cos(a) * out]);
    }
    return shape.build(0.5);
}

/** Shape variants of the trunk: how many limbs it forks into and where. */
export const TRUNK_FORMS = 4;

/** A log one unit long along x, about one unit thick, centered on the origin. */
export function log(): ShadedShape {
    const shape = new ShapeBuilder();
    shape.trunk(1, 0.5, 0.45, 9);
    const built = shape.build();
    const v = built.vertices;
    for (let i = 0; i < v.length; i += FLOATS_PER_VERTEX) {
        // Lay the trunk down with a quarter turn about z. A swap would mirror it and flip its faces.
        [v[i], v[i + 1]] = [v[i + 1]! - 0.5, -v[i]!];
        [v[i + 4], v[i + 5]] = [v[i + 5]!, -v[i + 4]!];
    }
    return built;
}

/** A cut stump on y = -0.5: a flared foot under a pale cut face. */
export function stump(): ShadedShape {
    const shape = new ShapeBuilder();
    shape.trunk(0.25, 0.62, 0.48, 8, ROOT_TINT, [0, -0.5, 0]);
    shape.trunk(0.72, 0.48, 0.42, 8, undefined, [0, -0.25, 0]);
    shape.lobe([0, 0.47, 0], [0.42, 0.04, 0.42], 3, 0, 1, "#f3dcb4");
    return shape.build(0.55);
}
