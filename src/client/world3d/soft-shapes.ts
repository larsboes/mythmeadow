import { hash01 } from "./detail";
import { ShapeBuilder, type ShadedShape } from "./shape-builder";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/** A narrow gold band around the local player's feet. Leave the center open for the soles. */
export function playerRing(): ShadedShape {
    const s = new ShapeBuilder();
    const segments = 32;
    const edge = (i: number, radius: number, height: number): [number, number, number] => {
        const a = i * Math.PI * 2 / segments;
        return [Math.cos(a) * radius, height, Math.sin(a) * radius];
    };
    for (let i = 0; i < segments; i++) {
        const arc = (inner: number, outer: number, y: number, color: string) =>
            s.slab([edge(i, inner, y), edge(i, outer, y), edge(i + 1, outer, y), edge(i + 1, inner, y)], 0.01, color);
        arc(0.209, 0.267, 0.016, "#71542b");
        arc(0.22, 0.256, 0.026, "#ffe193");
    }
    return s.build(1);
}

/** The crown's lobes are a shade darker than its leaf clumps, which keep the full color of the look. */
const CROWN_BODY = "#d3dcc6", CROWN_LEAVES = 34;

export function crown(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const lobes = 6 + (variant % 3);
    const tall = [1.32, 0.84, 1, 1.15, 0.95, 1.42][variant % 6]!;
    shape.lobe([0, 0, 0], [0.36, 0.36 * tall, 0.36], variant * 31, 0.1, 2, CROWN_BODY);
    for (let i = 0; i < lobes; i++) {
        const angle = (i / lobes) * Math.PI * 2 + hash01(variant, i, 1, 9) * 0.8;
        const out = 0.22 + hash01(variant, i, 2, 9) * 0.12;
        const r = 0.19 + hash01(variant, i, 3, 9) * 0.1;
        const y = (-0.16 + hash01(variant, i, 4, 9) * 0.3) * tall;
        shape.lobe([Math.sin(angle) * out, y, Math.cos(angle) * out], [r, r * 0.85, r], variant * 31 + i, 0.12, 2, CROWN_BODY);
    }
    // A cap of smaller lobes rounds the top into a dome.
    for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2 + variant;
        shape.lobe([Math.sin(angle) * 0.12, 0.26 * tall, Math.cos(angle) * 0.12], [0.2, 0.17, 0.2], variant * 7 + i, 0.12, 2, CROWN_BODY);
    }
    shape.roundNormals([0, -0.25, 0], 0.8);
    // Paler leaf clumps on the surface break the smooth lobes into foliage and fray the outline. They come
    // after the rounding and keep their own normals, so each clump catches the light by itself.
    for (let i = 0; i < CROWN_LEAVES; i++) {
        const angle = hash01(variant, i, 5, 9) * Math.PI * 2, up = hash01(variant, i, 6, 9);
        const ring = Math.sqrt(1 - (up * 0.9) ** 2) * (0.4 + hash01(variant, i, 7, 9) * 0.07);
        const size = 0.055 + hash01(variant, i, 8, 9) * 0.04;
        shape.lobe([Math.sin(angle) * ring, (-0.18 + up * 0.62) * tall, Math.cos(angle) * ring], [size * 1.4, size * 0.8, size], i, 0.28, 1, up < 0.45 ? "#b3cfa9" : "#fff3c8");
    }
    return shape.build(0.5);
}

/** Tiers of a conifer, from the widest at the foot to the tip. */
const PINE_TIERS = 5;

const PINE_GREEN = "#4c7358", PINE_SNOW = "#f1f5f6";

/**
 * A conifer crown of stacked, drooping tiers, one unit tall and wide, centered on the origin. A snowy
 * one carries its own colors: green tiers, each under a cap of snow.
 */
export function pine(variant: number, snowy = false): ShadedShape {
    const shape = new ShapeBuilder();
    for (let tier = 0; tier < PINE_TIERS; tier++) {
        const rise = tier / PINE_TIERS;
        const wide = (0.5 - rise * 0.36) * (0.9 + hash01(variant, tier, 1, 21) * 0.2);
        const lean: [number, number] = [(hash01(variant, tier, 2, 21) - 0.5) * 0.05, (hash01(variant, tier, 3, 21) - 0.5) * 0.05];
        const height = tier === PINE_TIERS - 1 ? 0.34 : 0.3, foot = -0.5 + rise * 0.83;
        shape.trunk(height, wide, wide * 0.22, 9, snowy ? PINE_GREEN : undefined, [lean[0], foot, lean[1]], lean);
        // Snow lies on the upper two thirds of a tier, a little outside the green.
        if (snowy) shape.trunk(height * 0.68, wide * 0.78, wide * 0.24, 9, PINE_SNOW, [lean[0], foot + height * 0.34, lean[1]], lean);
    }
    return shape.build(0.45);
}

/** A conifer under snow. */
export const snowPine = (variant: number) => pine(variant, true);

/** A low cluster of three or four lobes, about one unit across, resting on y = -0.5. */
export function bush(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const lobes = 3 + (variant % 2);
    for (let i = 0; i < lobes; i++) {
        const angle = (i / lobes) * Math.PI * 2 + variant;
        const r = 0.26 + hash01(variant, i, 5, 11) * 0.08;
        shape.lobe([Math.sin(angle) * 0.18, -0.5 + r * 0.8, Math.cos(angle) * 0.18], [r, r * 0.85, r], variant * 17 + i, 0.15);
    }
    return shape.build();
}

/** A rounded, lumpy stone about one unit across, centered on the origin. */
export function stone(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    shape.lobe([0, 0, 0], [0.5, 0.42, 0.46], variant * 13 + 5, 0.35, 1);
    return shape.build();
}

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

/** A unit-height trunk that narrows toward the crown, standing on y = -0.5. */
export function trunk(): ShadedShape {
    const shape = new ShapeBuilder();
    shape.trunk(1, 0.5, 0.3);
    const built = shape.build();
    for (let i = 1; i < built.vertices.length; i += FLOATS_PER_VERTEX) built.vertices[i]! -= 0.5;
    return built;
}

/** A unit box centered on the origin, for planks, rails and posts. */
export function beam(): ShadedShape {
    const shape = new ShapeBuilder();
    shape.box([0, 0, 0], [1, 1, 1]);
    return shape.build(0.85);
}

/** A clump of grass blades about one unit tall and wide, standing on y = -0.5. */
export function tuft(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const blades = 6 + (variant % 3);
    for (let i = 0; i < blades; i++) {
        const angle = (i / blades) * Math.PI * 2 + variant;
        const out = 0.08 + hash01(variant, i, 1, 21) * 0.16;
        const lean = 0.12 + hash01(variant, i, 2, 21) * 0.28;
        const height = 0.55 + hash01(variant, i, 3, 21) * 0.45;
        shape.trunk(height, 0.075, 0.006, 3, undefined, [Math.sin(angle) * out, -0.5, Math.cos(angle) * out], [Math.sin(angle) * lean, Math.cos(angle) * lean]);
    }
    return shape.build(0.5);
}

const petals = ["#f2d14b", "#f4efe6", "#e07a9a", "#9a86e0", "#f0a04a"] as const;

/** A small flower on a stalk, one unit tall on y = -0.5. Each variant has its own petal color. */
export function flower(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const petal = petals[variant % petals.length]!;
    shape.trunk(0.75, 0.04, 0.03, 4, "#5d8a4c", [0, -0.5, 0]);
    shape.lobe([0.14, -0.15, 0], [0.2, 0.05, 0.1], 1, 0, 1, "#6a9650");
    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        shape.lobe([Math.sin(a) * 0.2, 0.3, Math.cos(a) * 0.2], [0.17, 0.08, 0.17], i, 0, 1, petal);
    }
    shape.lobe([0, 0.34, 0], [0.13, 0.1, 0.13], 9, 0, 1, variant % petals.length === 0 ? "#c9822e" : "#f6d868");
    return shape.build(0.8);
}

/** A stand of reeds with seed heads, one unit tall on y = -0.5. */
export function reed(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    for (let i = 0; i < 5; i++) {
        const x = (hash01(variant, i, 1, 33) - 0.5) * 0.5, z = (hash01(variant, i, 2, 33) - 0.5) * 0.5;
        const height = 0.6 + hash01(variant, i, 3, 33) * 0.4;
        const lean: [number, number] = [(hash01(variant, i, 4, 33) - 0.5) * 0.2, (hash01(variant, i, 5, 33) - 0.5) * 0.2];
        shape.trunk(height, 0.03, 0.015, 4, "#7f9a52", [x, -0.5, z], lean);
        if (i % 2 === 0) shape.lobe([x + lean[0], -0.5 + height, z + lean[1]], [0.045, 0.13, 0.045], i, 0, 1, "#7a5a3a");
    }
    return shape.build(0.7);
}

/** A flat lily pad one unit across, with a bloom on some variants. */
export function lilyPad(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    shape.lobe([0, 0, 0], [0.5, 0.05, 0.44], variant, 0, 1, "#5f9a58");
    if (variant % 2) shape.lobe([0.08, 0.1, 0.05], [0.16, 0.12, 0.16], 3, 0.1, 1, "#f4dfe6");
    return shape.build(0.85);
}
