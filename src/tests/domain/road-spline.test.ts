import { expect, test } from "bun:test";
import { buildRoadNetwork, smoothPolyline } from "../../domain/terrain/road-spline";
import { districts, neighborTile } from "../../domain/valley-map";

test("smoothPolyline preserves endpoints while rounding staircase corners", () => {
    const raw = [[0, 0], [1, 0], [1, 1], [2, 1]] as const;
    const smoothed = smoothPolyline(raw, 2);
    expect(smoothed[0]).toEqual([0, 0]);
    expect(smoothed[smoothed.length - 1]).toEqual([2, 1]);
    expect(smoothed.length).toBeGreaterThan(raw.length);
});

test("buildRoadNetwork traces continuous polylines, junctions, and border exits", () => {
    // 5x5 grid with a T-junction at (2, 2) and an exit at the east border (4, 2)
    const roads = new Set(["2,1", "2,2", "2,3", "3,2", "4,2"]);
    const has = (x: number, z: number) => roads.has(`${x},${z}`);
    const hasNeighbor = (x: number, z: number, dx: number, dz: number) => {
        const nx = x + dx, nz = z + dz;
        if (nx === 5 && nz === 2) return true; // road continues east across seam
        return has(nx, nz);
    };
    const net = buildRoadNetwork(5, 0, 0, has, hasNeighbor);
    expect(net.junctions.length).toBe(1);
    expect(net.dots.length).toBe(0);
    expect(net.polylines.length).toBeGreaterThanOrEqual(3);
    // At least one polyline crosses the east border (x >= 5) perpendicularly
    const reachesEastBorder = net.polylines.some((line) =>
        line.some(([px]) => px >= 5));
    expect(reachesEastBorder).toBe(true);
});

test("every road reaching a shared district border connects to a road on the other side", () => {
    for (let z = 0; z < districts.length; z++) {
        const region = districts[z]!;
        for (let i = 0; i < region.size; i++) {
            for (const [x, y, dx, dz] of [[i, 0, 0, -1], [i, region.size - 1, 0, 1], [0, i, -1, 0], [region.size - 1, i, 1, 0]] as const) {
                if (!region.isPath(x, y)) continue;
                const next = neighborTile({ zone: z, x, z: y }, dx, dz);
                if (!next) continue;
                expect(districts[next.zone]!.isPath(next.x, next.z)).toBe(true);
            }
        }
    }
});
