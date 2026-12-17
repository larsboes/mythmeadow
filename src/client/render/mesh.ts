/** Normalized texture coordinates, origin at the top left. */
export type UV = readonly [u: number, v: number];
export type Vec3 = readonly [number, number, number];
/** Three vertex indices of one face. */
export type Triangle = readonly [number, number, number];

/**
 * A triangle mesh with packed streams. `vertices`, `normals`, `vertexColors`, `paintMasks` and `textureVertices`
 * hold three numbers per vertex, `detailUVs` two, `textureWeights` one; `faces` holds three vertex indices per
 * face. A fitted look keeps tens of thousands of vertices, so tuples per vertex would cost several times the memory.
 */
export type Mesh = {
    color: string;
    vertices: Positions;
    normals?: Float64Array;
    vertexColors?: Float64Array;
    paintMasks?: Float64Array;
    textureVertices?: Positions;
    textureWeights?: Float64Array;
    detailUVs?: Float64Array;
    faces: Uint16Array | Uint32Array;
};

/**
 * Positions. A decoded look keeps 16-bit fixed-point positions as `Float32Array`, which holds them exactly;
 * computed positions are `Float64Array`. Both read as the same numbers.
 */
export type Positions = Float32Array | Float64Array;

/** A procedural mesh under construction, as tuples. `packMesh` turns it into a `Mesh`. */
export type MeshDraft = {
    color: string;
    vertices: Vec3[];
    faces: Triangle[];
    normals?: Vec3[];
    vertexColors?: Vec3[];
};

/** Pack 3-vectors into one stream, three numbers per vector. */
export function packVec3s(list: readonly Vec3[]): Float64Array {
    const packed = new Float64Array(list.length * 3);
    for (let i = 0; i < list.length; i++) {
        const [x, y, z] = list[i]!;
        packed[3 * i] = x;
        packed[3 * i + 1] = y;
        packed[3 * i + 2] = z;
    }
    return packed;
}

/** Pack faces into one index stream. */
export function packFaces(faces: readonly Triangle[]): Uint32Array {
    const packed = new Uint32Array(faces.length * 3);
    for (let i = 0; i < faces.length; i++) packed.set(faces[i]!, 3 * i);
    return packed;
}

export function packMesh({ color, vertices, faces, normals, vertexColors }: MeshDraft): Mesh {
    const mesh: Mesh = { color, vertices: packVec3s(vertices), faces: packFaces(faces) };
    if (normals) mesh.normals = packVec3s(normals);
    if (vertexColors) mesh.vertexColors = packVec3s(vertexColors);
    return mesh;
}

/** The 3-vector at `index` of a packed stream. */
export function vec3At(list: Positions, index: number): Vec3 {
    const o = 3 * index;
    return [list[o]!, list[o + 1]!, list[o + 2]!];
}

/** Unpack a stream of 3-vectors into tuples. For small meshes and tests, not for fitted looks. */
export function unpackVec3s(list: Positions): Vec3[] {
    return Array.from({ length: list.length / 3 }, (_, i) => vec3At(list, i));
}

/** Map each 3-vector of a packed stream to a new one. */
export function mapVec3s(list: Positions, map: (x: number, y: number, z: number, index: number) => Vec3): Float64Array {
    const mapped = new Float64Array(list.length);
    for (let i = 0, o = 0; o < list.length; i++, o += 3) {
        const [x, y, z] = map(list[o]!, list[o + 1]!, list[o + 2]!, i);
        mapped[o] = x;
        mapped[o + 1] = y;
        mapped[o + 2] = z;
    }
    return mapped;
}

export function vertexCount(mesh: Pick<Mesh, "vertices">) {
    return mesh.vertices.length / 3;
}

export function faceCount(mesh: Pick<Mesh, "faces">) {
    return mesh.faces.length / 3;
}

export type Part = readonly [color: string, center: Vec3, radii: Vec3, pitch?: number];

/** Build a procedural ellipsoid mesh from a color, center, radii, and optional pitch. */
export function ellipsoid(
    [color, center, radii, pitch = 0]: Part,
    detail?: { rings: number; sides: number },
): Mesh {
    const rings = detail?.rings ?? 6;
    const sides = detail?.sides ?? 10;
    const vertices: Vec3[] = [];
    const faces: Triangle[] = [];
    const normals: Vec3[] | undefined = detail ? [] : undefined;
    const sin = Math.sin(pitch);
    const cos = Math.cos(pitch);
    const vertex = (x: number, y: number, z: number) => {
        vertices.push([center[0] + x, center[1] + y * cos - z * sin, center[2] + y * sin + z * cos]);
        if (normals) {
            const nx = x / (radii[0] ** 2), ny = y / (radii[1] ** 2), nz = z / (radii[2] ** 2);
            const length = Math.hypot(nx, ny, nz);
            normals.push([nx / length, (ny * cos - nz * sin) / length, (ny * sin + nz * cos) / length]);
        }
    };
    vertex(0, radii[1], 0);
    for (let ring = 1; ring < rings; ring++) {
        const polar = ring * Math.PI / rings;
        for (let side = 0; side < sides; side++) {
            const azimuth = side * 2 * Math.PI / sides;
            vertex(
                radii[0] * Math.sin(polar) * Math.cos(azimuth),
                radii[1] * Math.cos(polar),
                radii[2] * Math.sin(polar) * Math.sin(azimuth),
            );
        }
    }
    const bottom = vertices.length;
    vertex(0, -radii[1], 0);
    for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        faces.push([0, next + 1, side + 1]);
        for (let ring = 0; ring < rings - 2; ring++) {
            const near = 1 + ring * sides;
            const far = near + sides;
            faces.push([near + side, near + next, far + side], [near + next, far + next, far + side]);
        }
        const last = bottom - sides;
        faces.push([last + side, last + next, bottom]);
    }
    return packMesh(normals ? { color, vertices, faces, normals } : { color, vertices, faces });
}

/** Compute the unit face normal for triangle (a, b, c). */
export function faceNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
    const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
    const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
    const length = Math.hypot(nx, ny, nz);
    return [nx / length, ny / length, nz / length];
}

export type Ring = readonly [height: number, width: number, depth: number, offsetZ?: number, offsetX?: number];

/** Build a lofted cylindrical mesh from stacked elliptical rings with optional flat end caps. */
export function rings(color: string, profile: Ring[], segments = 14, ends: "closed" | "open" = "closed"): Mesh {
    const vertices: Vec3[] = [];
    const faces: Triangle[] = [];
    for (const [y, width, depth, offsetZ = 0, offsetX = 0] of profile) {
        for (let step = 0; step < segments; step++) {
            const angle = step * 2 * Math.PI / segments;
            vertices.push([offsetX + Math.cos(angle) * width, y, offsetZ + Math.sin(angle) * depth]);
        }
    }
    for (let row = 0; row < profile.length - 1; row++) {
        for (let i = 0; i < segments; i++) {
            const a = row * segments + i;
            const b = row * segments + (i + 1) % segments;
            faces.push([a, a + segments, b], [b, a + segments, b + segments]);
        }
    }
    const normals = vertices.map((_, index) => {
        const row = Math.floor(index / segments);
        const step = index % segments;
        const before = Math.max(0, row - 1) * segments + step;
        const after = Math.min(profile.length - 1, row + 1) * segments + step;
        const along = row * segments + (step + 1) % segments;
        const behind = row * segments + (step + segments - 1) % segments;
        const [x, y, z] = vertices[before]!;
        const [ax, ay, az] = vertices[after]!;
        const [bx, by, bz] = vertices[behind]!;
        const [cx, cy, cz] = vertices[along]!;
        return faceNormal([0, 0, 0], [ax - x, ay - y, az - z], [cx - bx, cy - by, cz - bz]);
    });
    if (ends === "open") return packMesh({ vertices, faces, normals, color });
    // Duplicate rim vertices so side normals do not round over a flat cap.
    for (const row of [0, profile.length - 1]) {
        const cap = vertices.length;
        const bottom = row === 0;
        vertices.push(...vertices.slice(row * segments, (row + 1) * segments));
        for (let i = 0; i < segments; i++) normals.push([0, bottom ? -1 : 1, 0]);
        for (let i = 1; i < segments - 1; i++) {
            faces.push(bottom ? [cap, cap + i, cap + i + 1] : [cap, cap + i + 1, cap + i]);
        }
    }
    return packMesh({ vertices, faces, normals, color });
}

/** Build an oval glasses rim torus around a center point. */
export function lensRim(color: string, [x, y, z]: Vec3): Mesh {
    const steps = 18, sides = 5;
    const vertices: Vec3[] = [];
    const faces: Triangle[] = [];
    for (let i = 0; i < steps; i++) {
        const angle = i * Math.PI * 2 / steps;
        for (let j = 0; j < sides; j++) {
            const cross = j * Math.PI * 2 / sides;
            const rim = .011 * Math.cos(cross);
            vertices.push([
                x + (.077 + rim) * Math.cos(angle),
                y + (.067 + rim) * Math.sin(angle),
                z + .011 * Math.sin(cross),
            ]);
        }
    }
    for (let i = 0; i < steps; i++) {
        const next = ((i + 1) % steps) * sides;
        const row = i * sides;
        for (let j = 0; j < sides; j++) {
            const across = (j + 1) % sides;
            faces.push([row + j, next + j, row + across], [next + j, next + across, row + across]);
        }
    }
    return packMesh({ color, vertices, faces });
}

/** Sweep a circular tube along a 3D polyline. */
export function thread(color: string, points: Vec3[], radius: number): Mesh {
    const vertices: Vec3[] = [];
    const faces: Triangle[] = [];
    const sides = 6;
    for (const [index, [x, y, z]] of points.entries()) {
        const before = points[Math.max(0, index - 1)]!;
        const after = points[Math.min(points.length - 1, index + 1)]!;
        const dx = after[0] - before[0], dy = after[1] - before[1], dz = after[2] - before[2];
        const planar = Math.hypot(dx, dy);
        const length = Math.hypot(dx, dy, dz);
        if (!planar) throw new Error("Detail thread needs a planar direction");
        const u: Vec3 = [-dy / planar, dx / planar, 0];
        const v: Vec3 = [-dx * dz / (length * planar), -dy * dz / (length * planar), planar / length];
        for (let side = 0; side < sides; side++) {
            const angle = side * 2 * Math.PI / sides;
            const a = Math.cos(angle) * radius, b = Math.sin(angle) * radius;
            vertices.push([x + a * u[0] + b * v[0], y + a * u[1] + b * v[1], z + b * v[2]]);
        }
        if (index === 0) continue;
        for (let side = 0; side < sides; side++) {
            const next = (side + 1) % sides;
            const row = index * sides;
            faces.push([row - sides + side, row - sides + next, row + side],
                [row - sides + next, row + next, row + side]);
        }
    }
    return packMesh({ vertices, faces, color });
}

/** Scale a #rrggbb hex color by a multiplier. */
export function tint(hex: string, multiplier: number) {
    return "#" + [1, 3, 5].map((i) =>
        Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * multiplier)).toString(16).padStart(2, "0"),
    ).join("");
}

/** Smoothstep interpolation between low and high. */
export function smooth(low: number, high: number, value: number) {
    const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
}

/** Convert #rrggbb hex to normalized [r, g, b] in 0..1. */
export function rgb(hex: string): Vec3 {
    const channel = (offset: number) => parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return [channel(1), channel(3), channel(5)];
}

/** Populate smooth area-weighted vertex normals on a procedural mesh in-place. */
export function smoothNormals(mesh: Mesh): Mesh {
    const { vertices: v, faces } = mesh;
    const accum = new Float64Array(v.length);
    for (let f = 0; f < faces.length; f += 3) {
        const a = 3 * faces[f]!, b = 3 * faces[f + 1]!, c = 3 * faces[f + 2]!;
        const ux = v[b]! - v[a]!, uy = v[b + 1]! - v[a + 1]!, uz = v[b + 2]! - v[a + 2]!;
        const vx = v[c]! - v[a]!, vy = v[c + 1]! - v[a + 1]!, vz = v[c + 2]! - v[a + 2]!;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const o of [a, b, c]) {
            accum[o] += nx; accum[o + 1] += ny; accum[o + 2] += nz;
        }
    }
    mesh.normals = mapVec3s(accum, (x, y, z): Vec3 => {
        const len = Math.hypot(x, y, z) || 1;
        return [x / len, y / len, z / len];
    });
    return mesh;
}
