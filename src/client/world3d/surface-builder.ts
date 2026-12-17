import { FLOATS_PER_VERTEX, type SurfaceMesh } from "./terrain-mesh";

export type Vec3 = readonly [number, number, number];

/** A terrain mesh whose vertices carry linear colors, as the ground and the walls do. */
export type ColoredMesh = SurfaceMesh & { readonly color: Float32Array };

/** Collects flat-shaded quads with one linear color per corner. */
export class SurfaceBuilder {
    private readonly floats: number[] = [];
    private readonly colors: number[] = [];
    private readonly indices: number[] = [];

    /**
     * Add a quad. The winding follows `outward`, so the default back-face cull keeps the visible side.
     * `color` is one color for the quad, or one per corner in the order of `points`.
     */
    quad(points: readonly [Vec3, Vec3, Vec3, Vec3], outward: Vec3, color: Vec3 | readonly [Vec3, Vec3, Vec3, Vec3], flatNormal = false) {
        const [a, b, c, d] = points;
        const colors = color.length === 4 ? color as readonly Vec3[] : [color, color, color, color] as Vec3[];
        let order = [0, 1, 2, 3];
        let normal = cross(sub(b, a), sub(c, a));
        // A stair's side is a triangle: two corners meet, and the first half of the quad has no area.
        if (dot(normal, normal) < 1e-12) normal = cross(sub(c, a), sub(d, a));
        if (dot(normal, outward) < 0) {
            order = [0, 3, 2, 1];
            normal = [-normal[0], -normal[1], -normal[2]];
        }
        const [nx, ny, nz] = flatNormal ? outward : normalize(normal);
        const base = this.floats.length / FLOATS_PER_VERTEX;
        for (const i of order) {
            const [x, y, z] = points[i]!;
            // Planar UVs: tops use x/z, walls use the horizontal run and the height.
            const u = Math.abs(nx) > 0.5 ? z : x;
            const v = Math.abs(ny) > 0.5 ? z : y;
            this.floats.push(x, y, z, u, nx, ny, nz, v);
            this.colors.push(...colors[i]!, 1);
        }
        this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    get empty() {
        return this.indices.length === 0;
    }

    build(): ColoredMesh {
        return { vertices: new Float32Array(this.floats), indices: new Uint32Array(this.indices), color: new Float32Array(this.colors) };
    }
}

export function sub(a: Vec3, b: Vec3): Vec3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot(a: Vec3, b: Vec3) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function normalize(v: Vec3): Vec3 {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
}

/** Scale a color by `light`. */
export function shadeColor(color: Vec3, light: number): Vec3 {
    return [color[0] * light, color[1] * light, color[2] * light];
}

/** Mix two colors: `t` 0 gives `a`, 1 gives `b`. */
export function mixColor(a: Vec3, b: Vec3, t: number): Vec3 {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
