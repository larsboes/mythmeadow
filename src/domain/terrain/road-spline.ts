export type RoadPoint = readonly [x: number, z: number];

export interface RoadNetwork {
    /** Smoothed continuous road polylines in district-local tile coordinates. */
    readonly polylines: readonly (readonly RoadPoint[])[];
    /** Junction centers (3- or 4-way intersections) that receive a subtle widened plaza. */
    readonly junctions: readonly RoadPoint[];
    /** Isolated single road tiles with no neighbors. */
    readonly dots: readonly RoadPoint[];
}

const DIRS: readonly (readonly [number, number])[] = [
    [0, -1], // N
    [1, 0],  // E
    [0, 1],  // S
    [-1, 0], // W
];

/** Deterministic subtle organic sway keyed to world coordinates; zeroed on border tiles for exact seam alignment. */
function swayOffset(x: number, z: number, size: number, originX: number, originZ: number): readonly [number, number] {
    if (x === 0 || z === 0 || x === size - 1 || z === size - 1) return [0, 0];
    const wx = originX + x, wz = originZ + z;
    return [Math.sin(wz * 1.35 + wx * 0.4) * 0.055, Math.cos(wx * 1.45 - wz * 0.35) * 0.05];
}

/** Apply Chaikin corner-cutting while keeping endpoints pinned for seamless borders. */
export function smoothPolyline(points: readonly RoadPoint[], iterations = 2): RoadPoint[] {
    if (points.length <= 2) return [...points];
    let current: RoadPoint[] = [...points];
    for (let iter = 0; iter < iterations; iter++) {
        const next: RoadPoint[] = [current[0]!];
        for (let i = 0; i < current.length - 1; i++) {
            const [ax, az] = current[i]!;
            const [bx, bz] = current[i + 1]!;
            if (i > 0) next.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]);
            if (i < current.length - 2) next.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
        }
        next.push(current[current.length - 1]!);
        current = next;
    }
    return current;
}

/**
 * Trace a district's road tiles into continuous smoothed polylines and junction plazas.
 * Border crossings extend slightly past the clip boundary perpendicularly so roads join seamlessly.
 */
export function buildRoadNetwork(
    size: number,
    originX: number,
    originZ: number,
    hasTrack: (x: number, z: number) => boolean,
    hasNeighborTrack: (x: number, z: number, dx: number, dz: number) => boolean,
): RoadNetwork {
    const junctions: RoadPoint[] = [];
    const dots: RoadPoint[] = [];
    const degree = (x: number, z: number) => DIRS.filter(([dx, dz]) => hasNeighborTrack(x, z, dx, dz)).length;
    const center = (x: number, z: number): RoadPoint => {
        const [sx, sz] = swayOffset(x, z, size, originX, originZ);
        return [x + 0.5 + sx, z + 0.5 + sz];
    };

    const visitedEdges = new Set<string>();
    const edgeKey = (ax: number, az: number, bx: number, bz: number) =>
        ax < bx || (ax === bx && az <= bz) ? `${ax},${az}:${bx},${bz}` : `${bx},${bz}:${ax},${az}`;

    const polylines: RoadPoint[][] = [];

    const traceFrom = (
        startX: number,
        startZ: number,
        firstDx: number,
        firstDz: number,
        entryPrefix?: readonly RoadPoint[],
    ) => {
        const key0 = edgeKey(startX, startZ, startX + firstDx, startZ + firstDz);
        if (visitedEdges.has(key0)) return;

        const pts: RoadPoint[] = entryPrefix ? [...entryPrefix, center(startX, startZ)] : [center(startX, startZ)];
        let cx = startX, cz = startZ;
        let dx = firstDx, dz = firstDz;

        while (true) {
            const nx = cx + dx, nz = cz + dz;
            const ek = edgeKey(cx, cz, nx, nz);
            if (visitedEdges.has(ek)) break;
            visitedEdges.add(ek);

            // Crossing out of district bounds: exit perpendicularly slightly past the clip edge
            if (nx < 0 || nz < 0 || nx >= size || nz >= size) {
                pts.push(
                    [cx + 0.5 + dx * 0.5, cz + 0.5 + dz * 0.5],
                    [cx + 0.5 + dx * 0.75, cz + 0.5 + dz * 0.75],
                );
                break;
            }

            pts.push(center(nx, nz));
            const deg = degree(nx, nz);
            if (deg !== 2) break;

            const nextDir = DIRS.find(([odx, odz]) => !(odx === -dx && odz === -dz) && hasNeighborTrack(nx, nz, odx, odz));
            if (!nextDir) break;
            cx = nx;
            cz = nz;
            dx = nextDir[0];
            dz = nextDir[1];
        }

        if (pts.length >= 2) polylines.push(smoothPolyline(pts, 2));
    };

    // 1. Start traces from border entries (as single continuous polylines into the district), dead-ends, and junctions
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            if (!hasTrack(x, z)) continue;
            const deg = degree(x, z);
            if (deg === 0) {
                dots.push(center(x, z));
                continue;
            }
            if (deg >= 3) junctions.push(center(x, z));

            const outBorder = DIRS.find(([dx, dz]) => {
                const nx = x + dx, nz = z + dz;
                return (nx < 0 || nz < 0 || nx >= size || nz >= size) && hasNeighborTrack(x, z, dx, dz);
            });

            if (deg === 2 && outBorder) {
                const [odx, odz] = outBorder;
                const inDir = DIRS.find(([dx, dz]) => !(dx === odx && dz === odz) && hasNeighborTrack(x, z, dx, dz));
                if (inDir) {
                    visitedEdges.add(edgeKey(x, z, x + odx, z + odz));
                    const prefix: RoadPoint[] = [
                        [x + 0.5 + odx * 0.75, z + 0.5 + odz * 0.75],
                        [x + 0.5 + odx * 0.5, z + 0.5 + odz * 0.5],
                    ];
                    traceFrom(x, z, inDir[0], inDir[1], prefix);
                    continue;
                }
            }

            if (deg !== 2 || outBorder) {
                for (const [dx, dz] of DIRS) {
                    if (hasNeighborTrack(x, z, dx, dz)) traceFrom(x, z, dx, dz);
                }
            }
        }
    }

    // 2. Catch any closed degree-2 loops
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            if (!hasTrack(x, z)) continue;
            for (const [dx, dz] of DIRS) {
                if (hasNeighborTrack(x, z, dx, dz)) traceFrom(x, z, dx, dz);
            }
        }
    }

    return { polylines, junctions, dots };
}
