import { hash01 } from "./detail-kinds";
import { type Point, ShapeBuilder, type ShadedShape } from "./shape-builder";

/** Tints over a grass look, from the root to the tip, so blades pale toward the light. */
const BLADE = ["#c6cfae", "#f2f4dc", "#ffffff"] as const;

/** A blade that arches out from (x, z) by `lean` and droops near its tip. Unit height on y = -0.5. */
function blade(shape: ShapeBuilder, x: number, z: number, angle: number, height: number, lean: number, width: number, hex: readonly string[]) {
    const [sx, sz] = [Math.sin(angle), Math.cos(angle)];
    const spine: Point[] = [0, 0.45, 0.8, 1].map((t) => [x + sx * lean * t ** 1.6, -0.5 + height * (t - 0.12 * t ** 3), z + sz * lean * t ** 1.6]);
    shape.ribbon(spine, [width, width * 0.8, width * 0.45, 0], [sz, 0, -sx], hex);
}

/** A clump of arching grass blades about one unit tall and wide, standing on y = -0.5. */
export function tuft(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const blades = 9 + (variant % 4);
    for (let i = 0; i < blades; i++) {
        const angle = (i / blades) * Math.PI * 2 + hash01(variant, i, 1, 21) * 0.9;
        const out = 0.04 + hash01(variant, i, 2, 21) * 0.1;
        blade(shape, Math.sin(angle) * out, Math.cos(angle) * out, angle, 0.55 + hash01(variant, i, 3, 21) * 0.45,
            0.15 + hash01(variant, i, 4, 21) * 0.3, 0.1, BLADE);
    }
    return shape.build(0.5);
}

const TALL_GREEN = "#6f9a4a", TALL_PALE = "#a9bd62", TALL_SEED = "#d8c27a";

/**
 * A patch of tall meadow grass, one unit tall and wide on y = -0.5: many slim blades and a few seed
 * stalks with pale heads. It carries its own colors and draws with a white material.
 */
export function tallGrass(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    for (let i = 0; i < 16; i++) {
        const angle = hash01(variant, i, 1, 23) * Math.PI * 2, out = Math.sqrt(hash01(variant, i, 2, 23)) * 0.34;
        blade(shape, Math.sin(angle) * out, Math.cos(angle) * out, angle, 0.6 + hash01(variant, i, 3, 23) * 0.4,
            0.08 + hash01(variant, i, 4, 23) * 0.22, 0.07, [TALL_GREEN, TALL_GREEN, TALL_PALE]);
    }
    for (let i = 0; i < 2 + (variant % 3); i++) {
        const x = (hash01(variant, i, 5, 23) - 0.5) * 0.5, z = (hash01(variant, i, 6, 23) - 0.5) * 0.5;
        const height = 0.85 + hash01(variant, i, 7, 23) * 0.3;
        const lean: [number, number] = [(hash01(variant, i, 8, 23) - 0.5) * 0.2, (hash01(variant, i, 9, 23) - 0.5) * 0.2];
        shape.trunk(height, 0.012, 0.008, 3, TALL_PALE, [x, -0.5, z], lean);
        shape.lobe([x + lean[0], -0.5 + height + 0.05, z + lean[1]], [0.03, 0.08, 0.03], i, 0, 0, TALL_SEED);
    }
    return shape.build(0.55);
}

const petals = ["#f2d14b", "#f4efe6", "#e07a9a", "#9a86e0", "#f0a04a"] as const;
const STEM = "#5d8a4c", LEAF = "#6a9650";

/** A flat five-petal bloom facing up, two-sided, with a raised heart. */
function bloom(shape: ShapeBuilder, at: Point, radius: number, petal: string, heart: string, seed: number) {
    const rim: Point[] = [];
    for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + seed;
        const r = i % 2 === 0 ? radius : radius * 0.45;
        rim.push([at[0] + Math.sin(a) * r, at[1] + (i % 2 === 0 ? 0.02 : 0), at[2] + Math.cos(a) * r]);
    }
    for (let i = 0; i < rim.length; i++) {
        const corners: Point[] = [at, rim[i]!, rim[(i + 1) % rim.length]!];
        shape.facet(corners, [at[0], at[1] - 1, at[2]], petal);
        shape.facet(corners, [at[0], at[1] + 1, at[2]], petal, 0.8);
    }
    shape.lobe([at[0], at[1] + 0.03, at[2]], [radius * 0.32, radius * 0.22, radius * 0.32], seed, 0, 0, heart);
}

/**
 * A cluster of three to five flowers of one color, one unit tall on y = -0.5, with leaves at the
 * foot. Each variant has its own petal color. A cluster replaces several single flowers, so a drift
 * reads as patches and costs fewer pieces.
 */
export function flower(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const petal = petals[variant % petals.length]!, heart = variant % petals.length === 0 ? "#c9822e" : "#f6d868";
    const stems = 3 + (variant % 3);
    for (let i = 0; i < stems; i++) {
        const angle = (i / stems) * Math.PI * 2 + hash01(variant, i, 1, 27);
        const out = i === 0 ? 0 : 0.2 + hash01(variant, i, 2, 27) * 0.14;
        const height = (i === 0 ? 0.85 : 0.5 + hash01(variant, i, 3, 27) * 0.3);
        const foot: Point = [Math.sin(angle) * out * 0.5, -0.5, Math.cos(angle) * out * 0.5];
        const lean: [number, number] = [Math.sin(angle) * out * 0.5, Math.cos(angle) * out * 0.5];
        shape.trunk(height, 0.025, 0.018, 3, STEM, foot, lean);
        bloom(shape, [foot[0] + lean[0], -0.5 + height, foot[2] + lean[1]], 0.15 + hash01(variant, i, 4, 27) * 0.05, petal, heart, i * 1.3);
        blade(shape, foot[0], foot[2], angle + 1.2, 0.3, 0.22, 0.12, [LEAF]);
    }
    return shape.build(0.75);
}

/**
 * A fern about one unit across on y = -0.5: fronds arch out from the middle and droop at their tips,
 * with leaflets along both sides.
 */
export function fern(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const fronds = 6 + (variant % 3);
    for (let i = 0; i < fronds; i++) {
        const angle = (i / fronds) * Math.PI * 2 + hash01(variant, i, 1, 31) * 0.6;
        const [sx, sz] = [Math.sin(angle), Math.cos(angle)];
        const reach = 0.36 + hash01(variant, i, 2, 31) * 0.14, lift = 0.5 + hash01(variant, i, 3, 31) * 0.3;
        const spine: Point[] = [0, 0.25, 0.5, 0.75, 1].map((t) => [sx * reach * t, -0.5 + lift * Math.sin(t * Math.PI * 0.8), sz * reach * t]);
        const side: Point = [sz, 0, -sx];
        shape.ribbon(spine, [0.03, 0.03, 0.025, 0.02, 0], side);
        for (let k = 1; k < spine.length - 1; k++) {
            const p = spine[k]!, size = 0.16 * (1 - k / spine.length);
            for (const flip of [-1, 1]) {
                const tip: Point = [p[0] + side[0] * flip * size + sx * size * 0.6, p[1] - size * 0.25, p[2] + side[2] * flip * size + sz * size * 0.6];
                const back: Point = [p[0] - sx * size * 0.4, p[1], p[2] - sz * size * 0.4];
                shape.facet([back, p, tip], [p[0], p[1] - 1, p[2]]);
                shape.facet([back, p, tip], [p[0], p[1] + 1, p[2]], undefined, 0.75);
            }
        }
    }
    return shape.build(0.55);
}

/** A low cluster of leafy lobes about one unit across, resting on y = -0.5 with a flattened foot. */
export function bush(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    leafMass(shape, variant);
    return shape.build(0.5);
}

function leafMass(shape: ShapeBuilder, variant: number, hex?: string) {
    const lobes = 4 + (variant % 3);
    shape.lobe([0, -0.22, 0], [0.32, 0.26, 0.32], variant * 5, 0.1, 1, hex);
    for (let i = 0; i < lobes; i++) {
        const angle = (i / lobes) * Math.PI * 2 + variant + hash01(variant, i, 4, 11) * 0.5;
        const r = 0.2 + hash01(variant, i, 5, 11) * 0.08, out = 0.2 + hash01(variant, i, 6, 11) * 0.08;
        shape.lobe([Math.sin(angle) * out, -0.5 + r * 0.75 + hash01(variant, i, 7, 11) * 0.12, Math.cos(angle) * out], [r, r * 0.8, r], variant * 17 + i, 0.12, 1, hex);
    }
    shape.roundNormals([0, -0.55, 0], 0.6);
}

const blossoms = ["#f1a7bd", "#f7f3ea", "#f4d35e", "#c9414b"] as const;
const SHRUB_LEAF = "#5f8b4a";

/**
 * A flowering shrub on y = -0.5: a leaf mass dotted with blossoms or berries of the variant's color.
 * It carries its own colors and draws with a white material.
 */
export function shrub(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    leafMass(shape, variant, SHRUB_LEAF);
    const color = blossoms[variant % blossoms.length]!;
    for (let i = 0; i < 14; i++) {
        const angle = hash01(variant, i, 1, 37) * Math.PI * 2, up = 0.15 + hash01(variant, i, 2, 37) * 0.8;
        const ring = Math.sqrt(1 - up * up) * 0.46;
        shape.lobe([Math.sin(angle) * ring, -0.32 + up * 0.36, Math.cos(angle) * ring], [0.045, 0.035, 0.045], i, 0, 0, color);
    }
    return shape.build(0.55);
}
