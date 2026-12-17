import { hash01 } from "./detail-kinds";
import { type Point, ShapeBuilder, type ShadedShape } from "./shape-builder";

/** Columns across a falling sheet and rows down it. */
const FALL_COLUMNS = 7, FALL_ROWS = 6;
/** Water at the lip, streaks in the fall, and foam where it lands. */
const FALL_DEEP = "#5fa7b8", FALL_STREAK = "#cfeef0", FALL_FOAM = "#f4fbfb";

/**
 * A sheet of falling water one unit wide and one unit tall: the lip at y = 0, z = 0, falling to
 * y = -1 in front of the face (+z). It curves out over the lip and down, with pale streaks in
 * columns that whiten toward the foot. It carries its own colors and draws with a white material.
 */
export function fallSheet(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const point = (column: number, row: number): Point => {
        const t = row / FALL_ROWS, x = column / FALL_COLUMNS - 0.5;
        const ripple = (hash01(variant, column, row, 71) - 0.5) * 0.04;
        return [x, -t - (row === 0 ? 0 : 0.02), 0.06 + 0.16 * Math.sqrt(t) + ripple];
    };
    for (let row = 0; row < FALL_ROWS; row++) {
        for (let column = 0; column < FALL_COLUMNS; column++) {
            const streak = hash01(variant, column, 0, 73) < 0.45;
            const t = row / FALL_ROWS;
            const hex = t > 0.66 ? FALL_FOAM : streak ? FALL_STREAK : FALL_DEEP;
            const quad = [point(column, row), point(column + 1, row), point(column + 1, row + 1), point(column, row + 1)];
            shape.facet(quad, [quad[0]![0], quad[0]![1], quad[0]![2] - 1], hex, 0.92 + hash01(variant, column, row, 75) * 0.08);
        }
    }
    // The lip: the water surface bends over the edge.
    for (let column = 0; column < FALL_COLUMNS; column++) {
        const a = point(column, 0), b = point(column + 1, 0);
        shape.facet([[a[0], 0, -0.12], [b[0], 0, -0.12], [b[0], b[1], b[2]], [a[0], a[1], a[2]]], [a[0], -1, 0], FALL_DEEP);
    }
    return shape.build(0.8);
}

/** Puffs of spray that hang over the foam, and how high the tallest one rises. */
const SPRAY_PUFFS = 5, SPRAY_RISE = 0.42;

/**
 * Foam where falling water lands: a ring of low, white puffs about one unit across, on y = 0, and
 * smaller puffs of spray that rise and thin out over it, closest to the falling sheet (-z).
 */
export function foam(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    shape.lobe([0, 0, 0], [0.5, 0.04, 0.32], variant, 0, 1, FALL_STREAK);
    for (let i = 0; i < 7; i++) {
        const x = (i / 6 - 0.5) * 0.9 + (hash01(variant, i, 1, 77) - 0.5) * 0.1;
        const z = (hash01(variant, i, 2, 77) - 0.5) * 0.3;
        const r = 0.1 + hash01(variant, i, 3, 77) * 0.08;
        shape.lobe([x, r * 0.3, z], [r, r * 0.55, r], variant * 7 + i, 0.25, 1, FALL_FOAM);
    }
    for (let i = 0; i < SPRAY_PUFFS; i++) {
        const rise = (0.25 + 0.75 * hash01(variant, i, 4, 77)) * SPRAY_RISE;
        const r = 0.13 - rise * 0.15;
        const x = (i / (SPRAY_PUFFS - 1) - 0.5) * 0.8 + (hash01(variant, i, 5, 77) - 0.5) * 0.12;
        shape.lobe([x, rise, -0.12 - hash01(variant, i, 6, 77) * 0.12], [r, r * 0.8, r], variant * 11 + i, 0.3, 1, FALL_FOAM);
    }
    return shape.build(0.8);
}
