import { hash01 } from "./detail-kinds";
import { ShapeBuilder, type ShadedShape } from "./shape-builder";

/** Moss over the grey of a stone's look, on faces that look up. */
const MOSS = "#d4e3a0";
/** Stones are cut flat this far below their middle, as a share of their half-height, so they sit in the soil. */
const BURIED = -0.3;

/**
 * Faceted stones about one unit across, resting on y = -0.5. Variant 0 is one mossy stone, 1 a bare
 * slab, 2 a big stone with two small ones against it, and 3 a split pair. Each face keeps its own
 * normal and tone, so the stones read as chipped rock instead of smooth lumps.
 */
export function boulder(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const form = variant % BOULDER_FORMS;
    const seed = variant * 13 + 5;
    const rest = (r: number) => -0.5 - BURIED * r;
    if (form === 0) shape.rock([0, rest(0.42), 0], [0.5, 0.42, 0.46], seed, 0.42, { floor: BURIED, top: MOSS });
    if (form === 1) shape.rock([0, rest(0.3), 0], [0.52, 0.3, 0.44], seed, 0.36, { floor: BURIED });
    if (form === 2) {
        shape.rock([0.06, rest(0.42), 0], [0.44, 0.42, 0.4], seed, 0.44, { floor: BURIED, top: MOSS });
        shape.rock([-0.38, rest(0.16), 0.18], [0.17, 0.16, 0.15], seed + 1, 0.4, { floor: BURIED });
        shape.rock([0.2, rest(0.12), 0.4], [0.13, 0.12, 0.12], seed + 2, 0.4, { floor: BURIED });
    }
    if (form === 3) {
        shape.rock([-0.2, rest(0.38), -0.06], [0.3, 0.38, 0.34], seed, 0.4, { floor: BURIED, top: MOSS });
        shape.rock([0.24, rest(0.28), 0.1], [0.26, 0.28, 0.3], seed + 3, 0.4, { floor: BURIED });
    }
    return shape.build(0.62);
}
export const BOULDER_FORMS = 4;

/** A flat, chipped stone about one unit across, centered on the origin: cobbles, pavers and ledges. */
export function pebble(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    shape.rock([0, 0, 0], [0.5, 0.42, 0.46], variant * 29 + 3, 0.3, { floor: -0.5, jitter: 0.12 });
    return shape.build(0.7);
}

/** A stack of two or three ledge stones at a cliff's foot, about one unit across on y = -0.5. */
export function scree(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const count = 2 + (variant % 2);
    for (let i = 0; i < count; i++) {
        const r = 0.34 - i * 0.08;
        const x = (hash01(variant, i, 1, 61) - 0.5) * 0.5, z = (hash01(variant, i, 2, 61) - 0.5) * 0.4;
        shape.rock([x, -0.5 + r * 0.6, z], [r * 1.2, r * 0.8, r], variant * 17 + i, 0.4, { floor: -0.75, top: i === 0 ? MOSS : undefined });
    }
    return shape.build(0.6);
}
