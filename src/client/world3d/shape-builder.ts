import { hash01 } from "./detail-kinds";
import { linearColor } from "./color";
import { FLOATS_PER_VERTEX } from "./terrain-mesh";

/**
 * Shape geometry with one linear color per vertex. A part without a tint is grey, so a material color
 * shows through; a tinted part carries its own color and draws with a white material.
 */
export type ShadedShape = { readonly vertices: Float32Array; readonly indices: Uint32Array; readonly color: Float32Array };

export type Point = [number, number, number];

const plain: Point = [1, 1, 1];
const tintOf = (hex?: string): Point => hex ? linearColor(hex).slice(0, 3) as Point : plain;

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

function normalOf(a: Point, b: Point, c: Point): Point {
    const n: Point = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    normalizeInPlace(n);
    return n;
}

function normalizeInPlace(p: Point) {
    const length = Math.hypot(...p) || 1;
    p[0] /= length; p[1] /= length; p[2] /= length;
}

/** Collects parts into one mesh. A shade runs from `baseShade` at the lowest vertex to 1 at the highest. */
export class ShapeBuilder {
    private readonly floats: number[] = [];
    private readonly tints: number[] = [];
    private readonly indices: number[] = [];

    private vertex(p: Point, n: Point, tint: Point) {
        this.floats.push(p[0], p[1], p[2], 0, n[0], n[1], n[2], 0);
        this.tints.push(tint[0], tint[1], tint[2]);
        return this.floats.length / FLOATS_PER_VERTEX - 1;
    }

    /** A flat polygon with one normal. The corners may run either way; the faces follow the normal. */
    private face(corners: readonly Point[], tint: Point) {
        const [a, b, c] = corners as [Point, Point, Point];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n: Point = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
        normalizeInPlace(n);
        const first = corners.map((corner) => this.vertex(corner, n, tint))[0]!;
        for (let i = 1; i < corners.length - 1; i++) this.indices.push(first, first + i, first + i + 1);
    }

    /**
     * A slab under a flat quad: `top` gives its upper corners and `drop` its thickness, straight down.
     * A pitched roof is two of them.
     */
    slab(top: readonly [Point, Point, Point, Point], drop: number, hex: string) {
        const tint = tintOf(hex);
        const bottom = top.map(([x, y, z]): Point => [x, y - drop, z]);
        const middle: Point = [0, 1, 2].map((axis) => top.reduce((sum, corner) => sum + corner[axis]!, 0) / 4 - (axis === 1 ? drop / 2 : 0)) as Point;
        const sides = [top, bottom, ...top.map((corner, i): Point[] => [corner, top[(i + 1) % 4]!, bottom[(i + 1) % 4]!, bottom[i]!])];
        for (const side of sides) {
            // Wind each side so it faces away from the slab's middle.
            const [a, b, c] = side as [Point, Point, Point];
            const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
                (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
            const out = n[0]! * (a[0] - middle[0]) + n[1]! * (a[1] - middle[1]) + n[2]! * (a[2] - middle[2]);
            this.face(out >= 0 ? side : [...side].reverse(), tint);
        }
    }

    /**
     * A box of `size` centered on `center`, turned by `yaw` about the vertical. With `ridge` above 0 the
     * top becomes a gable roof whose ridge runs along the box's x axis, `ridge` above the walls.
     */
    box(center: Point, size: Point, hex?: string, yaw = 0, ridge = 0) {
        const tint = tintOf(hex);
        const [hx, hy, hz] = [size[0] / 2, size[1] / 2, size[2] / 2];
        const cos = Math.cos(yaw), sin = Math.sin(yaw);
        const at = (x: number, y: number, z: number): Point => [center[0] + x * cos + z * sin, center[1] + y, center[2] - x * sin + z * cos];
        const corner = (sx: number, sy: number, sz: number) => at(sx * hx, sy * hy, sz * hz);
        // Corners are listed counter-clockwise seen from outside, so every face points away from the center.
        const sides: readonly (readonly [number, number, number])[][] = [
            [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
            [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
            [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
        ];
        for (const side of sides) this.face(side.map(([x, y, z]) => corner(x, y, z)), tint);
        if (ridge <= 0) return this.face([corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], tint);
        const west = at(-hx, hy + ridge, 0), east = at(hx, hy + ridge, 0);
        this.face([corner(-1, 1, 1), corner(1, 1, 1), east, west], tint);
        this.face([corner(1, 1, -1), corner(-1, 1, -1), west, east], tint);
        this.face([corner(1, 1, 1), corner(1, 1, -1), east], tint);
        this.face([corner(-1, 1, -1), corner(-1, 1, 1), west], tint);
    }

    /** Add a smooth, slightly lumpy ellipsoid. `lump` scales a stable radial bump per vertex. */
    lobe(center: Point, radii: Point, seed: number, lump = 0, levels = 1, hex?: string) {
        const tint = tintOf(hex);
        const { points, faces } = icosphere(levels);
        const base = this.floats.length / FLOATS_PER_VERTEX;
        for (const [i, [x, y, z]] of points.entries()) {
            const bump = 1 + lump * (hash01(seed, i, 7, 3) - 0.5);
            const px = x * radii[0] * bump, py = y * radii[1] * bump, pz = z * radii[2] * bump;
            const n: Point = [x / radii[0], y / radii[1], z / radii[2]];
            normalizeInPlace(n);
            this.vertex([center[0] + px, center[1] + py, center[2] + pz], n, tint);
        }
        for (const [a, b, c] of faces) this.indices.push(base + a, base + b, base + c);
    }

    /**
     * A flat polygon that faces away from `inside`, with its own normal. Use it for faceted shapes
     * whose corners come in either order. `shade` scales the tint, so facets can vary in tone.
     */
    facet(corners: readonly Point[], inside: Point, hex?: string, shade = 1) {
        const n = normalOf(corners[0]!, corners[1]!, corners[2]!);
        const mid = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis]!, 0) / corners.length);
        const out = n[0] * (mid[0]! - inside[0]) + n[1] * (mid[1]! - inside[1]) + n[2] * (mid[2]! - inside[2]);
        const tint = tintOf(hex).map((channel) => channel * shade) as Point;
        this.face(out >= 0 ? corners : [...corners].reverse(), tint);
    }

    /**
     * A faceted stone: an icosphere pushed in and out per corner, cut flat below `floor` (a share of
     * the vertical radius), with one normal per face. Faces that look up take `top` when it is given;
     * every face varies its tone by up to `jitter`, so the stone reads as chipped rock.
     */
    rock(center: Point, radii: Point, seed: number, lump: number, options: { levels?: number; floor?: number; hex?: string; top?: string; jitter?: number } = {}) {
        const { levels = 1, floor = -1, hex, top, jitter = 0.18 } = options;
        const { points, faces } = icosphere(levels);
        const placed = points.map(([x, y, z], i): Point => {
            const bump = 1 + lump * (hash01(seed, i, 7, 3) - 0.5);
            return [center[0] + x * radii[0] * bump, center[1] + Math.max(floor, y * bump) * radii[1], center[2] + z * radii[2] * bump];
        });
        for (const [i, [a, b, c]] of faces.entries()) {
            const corners = [placed[a]!, placed[b]!, placed[c]!];
            const n = normalOf(corners[0]!, corners[1]!, corners[2]!);
            this.facet(corners, center, top && n[1] > 0.55 ? top : hex, 1 - jitter * hash01(seed, i, 9, 5));
        }
    }

    /**
     * A conifer tier: a cone from `apex` down to a star-shaped skirt of `points` drooping tips, closed
     * underneath. With `cap`, the upper `capShare` of every side carries that color, as snow does.
     */
    skirt(foot: number, height: number, radius: number, points: number, seed: number, options: { hex?: string; cap?: string; capShare?: number; lean?: readonly [number, number] } = {}) {
        const { hex, cap, capShare = 0.55, lean = [0, 0] } = options;
        const apex: Point = [lean[0], foot + height, lean[1]];
        const ring: Point[] = [];
        for (let i = 0; i < points * 2; i++) {
            const a = (i / (points * 2)) * Math.PI * 2 + hash01(seed, i, 1, 41) * 0.25;
            const tip = i % 2 === 0;
            const r = radius * (tip ? 0.92 + hash01(seed, i, 2, 41) * 0.16 : 0.66);
            ring.push([Math.sin(a) * r, foot + (tip ? -height * 0.1 : height * 0.1), Math.cos(a) * r]);
        }
        const axis: Point = [lean[0] * 0.5, foot + height * 0.5, lean[1] * 0.5];
        const under: Point = [0, foot + height * 0.22, 0];
        for (let i = 0; i < ring.length; i++) {
            const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
            const shade = 0.9 + hash01(seed, i, 3, 41) * 0.1;
            if (cap) {
                const mid = (p: Point): Point => [apex[0] + (p[0] - apex[0]) * capShare, apex[1] + (p[1] - apex[1]) * capShare, apex[2] + (p[2] - apex[2]) * capShare];
                this.facet([apex, mid(a), mid(b)], axis, cap, shade);
                this.facet([mid(a), a, b, mid(b)], axis, hex, shade);
            } else {
                this.facet([apex, a, b], axis, hex, shade);
            }
            // The underside faces down, toward a point above it.
            this.facet([under, b, a], [0, foot + height, 0], hex, 0.55);
        }
    }

    /**
     * A thin, two-sided ribbon through `spine`, `widths[i]` wide at each point, flat across `side`.
     * Grass blades and fern fronds are ribbons. Both faces carry the tint, so a blade never vanishes.
     * A list of colors tints the segments from the root, and the last color fills the rest.
     */
    ribbon(spine: readonly Point[], widths: readonly number[], side: Point, hex?: string | readonly string[]) {
        for (let i = 0; i < spine.length - 1; i++) {
            const [a, b] = [spine[i]!, spine[i + 1]!];
            const [wa, wb] = [widths[i]! / 2, widths[i + 1]! / 2];
            const quad: Point[] = [
                [a[0] - side[0] * wa, a[1] - side[1] * wa, a[2] - side[2] * wa], [a[0] + side[0] * wa, a[1] + side[1] * wa, a[2] + side[2] * wa],
                [b[0] + side[0] * wb, b[1] + side[1] * wb, b[2] + side[2] * wb], [b[0] - side[0] * wb, b[1] - side[1] * wb, b[2] - side[2] * wb],
            ];
            // A tip that tapers to nothing is a triangle.
            const corners = wb === 0 ? quad.slice(0, 3) : quad;
            if (normalOf(corners[0]!, corners[1]!, corners[2]!).every((v) => v === 0)) continue;
            const tint = tintOf(typeof hex === "string" || hex === undefined ? hex : hex[Math.min(i, hex.length - 1)]);
            this.face(corners, tint);
            this.face([...corners].reverse(), tint);
        }
    }

    /** A tapered cylinder standing on `foot`, or on the origin. `lean` shifts its top sideways. */
    trunk(height: number, bottom: number, top: number, sides = 7, hex?: string, foot: Point = [0, 0, 0], lean: readonly [number, number] = [0, 0]) {
        const tint = tintOf(hex);
        const base = this.floats.length / FLOATS_PER_VERTEX;
        for (let i = 0; i <= sides; i++) {
            const a = (i / sides) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
            // The normal is the outward direction with its part along the side removed, so a leaning
            // cylinder shades like a straight one turned over.
            const side: Point = [lean[0] + sx * (top - bottom), height, lean[1] + sz * (top - bottom)];
            normalizeInPlace(side);
            const along = sx * side[0] + sz * side[2];
            const n: Point = [sx - along * side[0], -along * side[1], sz - along * side[2]];
            normalizeInPlace(n);
            this.vertex([foot[0] + sx * bottom, foot[1], foot[2] + sz * bottom], n, tint);
            this.vertex([foot[0] + lean[0] + sx * top, foot[1] + height, foot[2] + lean[1] + sz * top], n, tint);
        }
        for (let i = 0; i < sides; i++) {
            const a = base + i * 2;
            this.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
    }

    /**
     * Bend every normal toward the direction away from `center`, by `blend` in 0–1. A crown of many
     * lobes then takes light as one soft volume instead of a pile of separate balls.
     */
    roundNormals(center: Point, blend: number) {
        const f = this.floats;
        for (let i = 0; i < f.length; i += FLOATS_PER_VERTEX) {
            const out: Point = [f[i]! - center[0], f[i + 1]! - center[1], f[i + 2]! - center[2]];
            normalizeInPlace(out);
            const n: Point = [f[i + 4]! + (out[0] - f[i + 4]!) * blend, f[i + 5]! + (out[1] - f[i + 5]!) * blend, f[i + 6]! + (out[2] - f[i + 6]!) * blend];
            normalizeInPlace(n);
            // A face that looks back into the volume keeps its own normal, so no normal ever opposes its face.
            if (n[0] * f[i + 4]! + n[1] * f[i + 5]! + n[2] * f[i + 6]! < 0.6) continue;
            f[i + 4] = n[0]; f[i + 5] = n[1]; f[i + 6] = n[2];
        }
    }

    build(baseShade = BASE_SHADE): ShadedShape {
        const vertices = new Float32Array(this.floats);
        let low = Infinity, high = -Infinity;
        for (let i = 1; i < vertices.length; i += FLOATS_PER_VERTEX) {
            low = Math.min(low, vertices[i]!);
            high = Math.max(high, vertices[i]!);
        }
        const color = new Float32Array((vertices.length / FLOATS_PER_VERTEX) * 4);
        for (let v = 0; v < vertices.length / FLOATS_PER_VERTEX; v++) {
            const t = (vertices[v * FLOATS_PER_VERTEX + 1]! - low) / (high - low || 1);
            // Height gives the broad gradient; the normal adds a lit top and a darker underside to each part.
            const facing = vertices[v * FLOATS_PER_VERTEX + 5]! * 0.5 + 0.5;
            const shade = baseShade + (1 - baseShade) * (0.6 * t ** 0.7 + 0.4 * facing);
            color.set([this.tints[v * 3]! * shade, this.tints[v * 3 + 1]! * shade, this.tints[v * 3 + 2]! * shade, 1], v * 4);
        }
        return { vertices, indices: new Uint32Array(this.indices), color };
    }
}
