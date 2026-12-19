import { hash01 } from "./detail-kinds";
import { ShapeBuilder, type ShadedShape } from "./shape-builder";

/**
 * Bands of the local player's ground ring, from the bottom up: a dark rim that sets the ring off from
 * grass and sand paths alike, an amber band, and a cream highlight. Radii and heights are in tiles.
 */
const RING_BANDS = [
    { inner: 0.215, outer: 0.355, height: 0.016, color: "#5b3d18" },
    { inner: 0.232, outer: 0.338, height: 0.026, color: "#f0b23c" },
    { inner: 0.252, outer: 0.278, height: 0.032, color: "#fff0c2" },
] as const;

/** A wide gold ring around the local player's feet. Leave the center open for the soles. */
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
        for (const { inner, outer, height, color } of RING_BANDS) arc(inner, outer, height, color);
    }
    return s.build(1);
}

/** A unit box centered on the origin, for planks, rails and posts. */
export function beam(): ShadedShape {
    const shape = new ShapeBuilder();
    shape.box([0, 0, 0], [1, 1, 1]);
    return shape.build(0.85);
}

/** Two low panels along one tile edge. Straight steps cross at the middle, diagonals at the ends. */
export function fence(): ShadedShape {
    const shape = new ShapeBuilder();
    for (const center of [-0.23, 0.23]) {
        for (const x of [center - 0.11, center + 0.11]) {
            shape.box([x, 0.09, 0], [0.048, 0.26, 0.05], "#835237");
            shape.box([x, 0.225, 0], [0.052, 0.018, 0.054], "#d9a367", 0, 0.01);
        }
        shape.box([center, 0.16, 0], [0.28, 0.045, 0.032], "#bd824a");
        shape.box([center, 0.08, 0], [0.28, 0.038, 0.032], "#a56c3d");
    }
    return shape.build(0.75);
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
