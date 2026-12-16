import { hash01 } from "./detail";
import { ShapeBuilder, type ShadedShape } from "./shape-builder";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/**
 * A rounded crown of overlapping lobes, about one unit across and centered on the origin. Each
 * variant places its lobes differently, so neighboring trees do not repeat.
 */
export function crown(variant: number): ShadedShape {
    const shape = new ShapeBuilder();
    const lobes = 5 + (variant % 3);
    shape.lobe([0, 0.05, 0], [0.38, 0.34, 0.38], variant * 31, 0.12);
    for (let i = 0; i < lobes; i++) {
        const angle = (i / lobes) * Math.PI * 2 + hash01(variant, i, 1, 9) * 0.8;
        const out = 0.2 + hash01(variant, i, 2, 9) * 0.12;
        const r = 0.2 + hash01(variant, i, 3, 9) * 0.1;
        const y = -0.1 + hash01(variant, i, 4, 9) * 0.3;
        shape.lobe([Math.sin(angle) * out, y, Math.cos(angle) * out], [r, r * 0.9, r], variant * 31 + i, 0.15);
    }
    return shape.build();
}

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
