import { hash01 } from "./detail-kinds";
import { ShapeBuilder, type ShadedShape } from "./shape-builder";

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

/** A unit box centered on the origin, for planks, rails and posts. */
export function beam(): ShadedShape {
    const shape = new ShapeBuilder();
    shape.box([0, 0, 0], [1, 1, 1]);
    return shape.build(0.85);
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
