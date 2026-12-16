import { hash01 } from "./detail";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/** Shape geometry with a grey vertex shade that darkens the material color toward the base. */
export type ShadedShape = { readonly vertices: Float32Array; readonly indices: Uint32Array; readonly color: Float32Array };

type Point = [number, number, number];

/** Shade at the bottom of a shape; the top keeps the full material color. */
const BASE_SHADE = 0.55;

/** A unit icosphere (radius 1) with `levels` subdivisions: 12, 42 or 162 vertices. */
function icosphere(levels: number) {
    const t = (1 + Math.sqrt(5)) / 2;
    const points: Point[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    let faces: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (const p of points) normalizeInPlace(p);
    for (let level = 0; level < levels; level++) {
        const midpoints = new Map<string, number>();
        const mid = (a: number, b: number) => {
            const key = a < b ? `${a},${b}` : `${b},${a}`;
            let index = midpoints.get(key);
            if (index === undefined) {
                const p: Point = [(points[a]![0] + points[b]![0]) / 2, (points[a]![1] + points[b]![1]) / 2, (points[a]![2] + points[b]![2]) / 2];
                normalizeInPlace(p);
                index = points.push(p) - 1;
                midpoints.set(key, index);
            }
            return index;
        };
        faces = faces.flatMap(([a, b, c]) => {
            const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
            return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]] as [number, number, number][];
        });
    }
    return { points, faces };
}

function normalizeInPlace(p: Point) {
    const length = Math.hypot(...p) || 1;
    p[0] /= length; p[1] /= length; p[2] /= length;
}

/** Collects lobes into one mesh. Shade runs from `BASE_SHADE` at `bottom` to 1 at `top`. */
class ShapeBuilder {
    private readonly floats: number[] = [];
    private readonly shades: number[] = [];
    private readonly indices: number[] = [];

    /** Add a smooth, slightly lumpy ellipsoid. `lump` scales a stable radial bump per vertex. */
    lobe(center: Point, radii: Point, seed: number, lump = 0, levels = 1) {
        const { points, faces } = icosphere(levels);
        const base = this.floats.length / FLOATS_PER_VERTEX;
        for (const [i, [x, y, z]] of points.entries()) {
            const bump = 1 + lump * (hash01(seed, i, 7, 3) - 0.5);
            const px = x * radii[0] * bump, py = y * radii[1] * bump, pz = z * radii[2] * bump;
            const n: Point = [x / radii[0], y / radii[1], z / radii[2]];
            normalizeInPlace(n);
            this.floats.push(center[0] + px, center[1] + py, center[2] + pz, 0, n[0], n[1], n[2], 0);
        }
        for (const [a, b, c] of faces) this.indices.push(base + a, base + b, base + c);
    }

    /** A tapered, closed-top cylinder standing on y = 0. */
    trunk(height: number, bottom: number, top: number, sides = 7) {
        const base = this.floats.length / FLOATS_PER_VERTEX;
        for (let i = 0; i <= sides; i++) {
            const a = (i / sides) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
            const slope = (bottom - top) / height;
            const n: Point = [sx, slope, sz];
            normalizeInPlace(n);
            this.floats.push(sx * bottom, 0, sz * bottom, 0, n[0], n[1], n[2], 0);
            this.floats.push(sx * top, height, sz * top, 0, n[0], n[1], n[2], 0);
        }
        for (let i = 0; i < sides; i++) {
            const a = base + i * 2;
            this.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
    }

    build(): ShadedShape {
        const vertices = new Float32Array(this.floats);
        let low = Infinity, high = -Infinity;
        for (let i = 1; i < vertices.length; i += FLOATS_PER_VERTEX) {
            low = Math.min(low, vertices[i]!);
            high = Math.max(high, vertices[i]!);
        }
        const color = new Float32Array((vertices.length / FLOATS_PER_VERTEX) * 4);
        for (let v = 0; v < vertices.length / FLOATS_PER_VERTEX; v++) {
            const t = (vertices[v * FLOATS_PER_VERTEX + 1]! - low) / (high - low || 1);
            const shade = BASE_SHADE + (1 - BASE_SHADE) * t ** 0.7;
            color.set([shade, shade, shade, 1], v * 4);
        }
        return { vertices, indices: new Uint32Array(this.indices), color };
    }
}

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
