import { describe, expect, test } from "bun:test";
import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { sampleWorldTile } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import { meshDistrict } from "../../client/world3d/district-parts";
import { GROUND_STEPS, groundHeight, SHORE_STEPS, touchesWater } from "../../client/world3d/ground-mesh";
import { districtSampler } from "../../client/world3d/district-meshes";
import {
    FLOATS_PER_VERTEX, LEVEL_RISE, SKIRT_BASE, Surface, tileCorners, type TileSampler, WATER_DROP,
} from "../../client/world3d/terrain-mesh";
import { ROCK_ROW, ROCK_STOPS } from "../../client/world3d/wall-mesh";
import { STAIR_STEPS } from "../../client/world3d/stair-mesh";

type Cell = { kind: GroundKind; level: number };

/** A sampler over a small authored grid at the world origin. */
function grid(rows: readonly (readonly Cell[])[]): TileSampler {
    return (wx, wz) => rows[wz]?.[wx];
}

const grass = (level = 0): Cell => ({ kind: Ground.Grass, level });
const water: Cell = { kind: Ground.Water, level: 0 };
const path: Cell = { kind: Ground.Path, level: 0 };

function part(parts: ReturnType<typeof meshDistrict>, surface: Surface) {
    return parts.find((candidate) => candidate.surface === surface);
}

/** Ground heights keyed by position, so a test can compare the vertices that tiles share. */
function heights(vertices: Float32Array) {
    const byPoint = new Map<string, number[]>();
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) {
        const key = `${vertices[i]!.toFixed(4)},${vertices[i + 2]!.toFixed(4)}`;
        byPoint.set(key, [...byPoint.get(key) ?? [], vertices[i + 1]!]);
    }
    return byPoint;
}

describe("world3d terrain mesh", () => {
    test("a lone tile gets a ground grid and four skirt walls", () => {
        const parts = meshDistrict(grid([[grass()]]), [0, 0], 1);
        const ground = part(parts, Surface.Ground)!;
        expect(ground.vertices.length / FLOATS_PER_VERTEX).toBe((GROUND_STEPS + 1) ** 2);
        expect(ground.indices.length).toBe(GROUND_STEPS ** 2 * 6);
        expect(ground.color!.length).toBe((GROUND_STEPS + 1) ** 2 * 4);
        // Each skirt wall is a rock face: strata of facets between the stops along the tile edge, with
        // ledges and a grass lip on top. Every wall vertex carries a color.
        const strata = Math.floor(-SKIRT_BASE / ROCK_ROW) * (ROCK_STOPS.length - 1);
        const cliff = part(parts, Surface.Cliff)!;
        expect(cliff.indices.length).toBeGreaterThanOrEqual(4 * strata * 6);
        expect(cliff.color!.length).toBe((cliff.vertices.length / FLOATS_PER_VERTEX) * 4);
    });

    test("a tile inside uniform ground is one quad", () => {
        const field = Array.from({ length: 3 }, () => [grass(), grass(), grass()]);
        const ground = part(meshDistrict(grid(field), [1, 1], 1), Surface.Ground)!;
        expect(ground.indices.length).toBe(6);
    });

    test("path and grass keep distinct colors at the same edge without adding vertices", () => {
        const sample = grid([[grass(), path]]);
        const left = part(meshDistrict(sample, [0, 0], 1), Surface.Ground)!;
        const right = part(meshDistrict(sample, [1, 0], 1), Surface.Ground)!;
        const row = GROUND_STEPS + 1;
        for (const mesh of [left, right]) expect(mesh.vertices.length).toBe(row * row * FLOATS_PER_VERTEX);
        for (let j = 0; j < row; j++) {
            const a = j * row + GROUND_STEPS, b = j * row;
            const point = (mesh: typeof left, i: number) => mesh.vertices.slice(i * FLOATS_PER_VERTEX, i * FLOATS_PER_VERTEX + 3);
            expect(point(left, a)).toEqual(point(right, b));
            expect(left.color![a * 4]!).toBeLessThan(left.color![a * 4 + 1]!);
            expect(right.color![b * 4]!).toBeGreaterThan(right.color![b * 4 + 1]!);
        }
    });

    test("a raised tile draws a cliff only toward the lower side", () => {
        const vertices = part(meshDistrict(grid([[grass(1), grass(0)]]), [0, 0], 2), Surface.Cliff)!.vertices;
        // The face between the tiles stands on the edge x = 1 and bulges toward the low tile. The skirt
        // walls beside it bulge past z = 0 and z = 1, so they fall outside this box.
        const ys: number[] = [];
        for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX * 4) {
            const corner = (k: number, axis: number) => vertices[i + k * FLOATS_PER_VERTEX + axis]!;
            const inside = [0, 1, 2, 3].every((k) => corner(k, 0) >= 1 && corner(k, 0) < 1.5 && corner(k, 2) >= 0 && corner(k, 2) <= 1);
            if (inside) ys.push(...[0, 1, 2, 3].map((k) => corner(k, 1)));
        }
        const found = ys.length > 0;
        expect(Math.max(...ys)).toBeCloseTo(LEVEL_RISE);
        expect(Math.min(...ys)).toBeCloseTo(0);
        expect(found).toBe(true);
    });

    test("water carves a bed below a flat plane and the far bank stays dry", () => {
        const sample = grid([[grass(), grass(), water, water, water]]);
        expect(tileCorners(sample, 3, 0)).toEqual([-WATER_DROP, -WATER_DROP, -WATER_DROP, -WATER_DROP]);
        const parts = meshDistrict(sample, [0, 0], 5);
        const plane = part(parts, Surface.Water)!;
        for (let i = 1; i < plane.vertices.length; i += FLOATS_PER_VERTEX) expect(plane.vertices[i]).toBeCloseTo(-WATER_DROP);
        const ground = heights(part(parts, Surface.Ground)!.vertices);
        expect(Math.min(...ground.get("3.0000,0.0000")!)).toBeLessThan(-WATER_DROP);
        expect(ground.get("0.0000,0.0000")![0]).toBeCloseTo(0);
        // Same-level banks need no wall: the ground slopes into the water.
        const walls = part(parts, Surface.Cliff)!;
        for (let i = 0; i < walls.vertices.length; i += FLOATS_PER_VERTEX) {
            // A wall between two tiles would stand inside the row. The skirt's rock faces bulge away from it.
            const x = walls.vertices[i]!, z = walls.vertices[i + 2]!;
            if (z > 0 && z < 1) expect(x <= 0 || x >= 5, `wall vertex at ${x},${z}`).toBe(true);
        }
    });

    test("tiles on one level share their edge heights, so the ground has no cracks", () => {
        const sample = grid([[grass(), path, water], [path, water, grass()], [grass(), grass(), path]]);
        for (const ys of heights(part(meshDistrict(sample, [0, 0], 3), Surface.Ground)!.vertices).values()) {
            for (const y of ys) expect(y).toBeCloseTo(ys[0]!, 6);
        }
    });

    test("stairs with a landing draw as steps that climb a full level, in place of a ramp", () => {
        const stairs = { kind: Ground.Stairs, level: 0 };
        const parts = meshDistrict(grid([[grass(), stairs, grass(1)]]), [0, 0], 3);
        const ground = part(parts, Surface.Ground)!;
        for (let i = 0; i < ground.vertices.length; i += FLOATS_PER_VERTEX) {
            const x = ground.vertices[i]!;
            expect(x <= 1 || x >= 2, `ground vertex at ${x}`).toBe(true);
        }
        const treads = new Set<string>();
        const walls = part(parts, Surface.Cliff)!.vertices;
        for (let i = 0; i < walls.length; i += FLOATS_PER_VERTEX) {
            const [x, y, ny] = [walls[i]!, walls[i + 1]!, walls[i + 5]!];
            if (x > 1 && x < 2 && ny > 0.99 && y > 0 && y < LEVEL_RISE) treads.add(y.toFixed(4));
        }
        expect(treads.size).toBe(STAIR_STEPS);
    });

    test("stairs slope up toward the higher walkable neighbor", () => {
        const sample = grid([[{ kind: Ground.Stairs, level: 0 }, grass(1)]]);
        const [nw, ne, se, sw] = tileCorners(sample, 0, 0)!;
        expect([nw, sw]).toEqual([0, 0]);
        expect([ne, se]).toEqual([LEVEL_RISE, LEVEL_RISE]);
    });

    test("every district grounds each tile with upward normals", () => {
        const sample: TileSampler = (wx, wz) => sampleWorldTile(districts, wx, wz);
        for (const { origin, size, name } of districts) {
            const ground = part(meshDistrict(sample, origin, size), Surface.Ground)!;
            expect(ground.indices.length, name).toBeGreaterThanOrEqual(size * size * 6);
            for (let i = 5; i < ground.vertices.length; i += FLOATS_PER_VERTEX) expect(ground.vertices[i]!).toBeGreaterThan(0);
        }
    });

    test("every cliff triangle with area winds toward its normal, stair sides included", () => {
        for (const { name, origin, size } of districts) {
            const walls = part(meshDistrict((x, z) => sampleWorldTile(districts, x, z), origin, size), Surface.Cliff);
            if (!walls) continue;
            const { vertices, indices } = walls;
            let wrong = 0;
            for (let t = 0; t < indices.length; t += 3) {
                const [a, b, c] = [0, 1, 2].map((k) => indices[t + k]! * FLOATS_PER_VERTEX) as [number, number, number];
                const edge = (from: number, to: number) => [0, 1, 2].map((axis) => vertices[to + axis]! - vertices[from + axis]!);
                const u = edge(a, b), v = edge(a, c);
                const facing = (u[1]! * v[2]! - u[2]! * v[1]!) * vertices[a + 4]! + (u[2]! * v[0]! - u[0]! * v[2]!) * vertices[a + 5]!
                    + (u[0]! * v[1]! - u[1]! * v[0]!) * vertices[a + 6]!;
                if (facing < -1e-9) wrong++;
            }
            expect(wrong, name).toBe(0);
        }
    });
});

describe("world3d shore grid", () => {
    test("height queries skip color inputs and match the drawn water bed along a shore", () => {
        const sample = grid([[grass(), water], [path, grass()]]);
        const ground = part(meshDistrict(sample, [0, 0], 2), Surface.Ground)!;
        let colorReads = 0;
        const heightOnly: TileSampler = (x, z) => {
            const tile = sample(x, z);
            return tile && { ...tile, get zone() { colorReads++; return 0; } };
        };
        const { vertices } = ground;
        for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) {
            const x = vertices[i]!, z = vertices[i + 2]!;
            if (x < 2 && z < 2) expect(groundHeight(heightOnly, x, z)).toBeCloseTo(vertices[i + 1]!, 5);
        }
        expect(colorReads).toBe(0);
    });

    test("a water tile meshes on the finer shore grid", () => {
        const sample = grid([[grass(), water, grass()]]);
        const ground = part(meshDistrict(sample, [1, 0], 1), Surface.Ground)!;
        expect(ground.vertices.length / FLOATS_PER_VERTEX).toBe((SHORE_STEPS + 1) ** 2);
    });

    test("ground runs straight along every edge where the shore grid meets the coarser grid, so no crack opens", () => {
        let edges = 0;
        for (const { origin: [ox, oz], size } of districts) {
            for (let tz = oz; tz < oz + size; tz++) {
                for (let tx = ox; tx < ox + size; tx++) {
                    const tile = districtSampler(tx, tz);
                    if (!tile || !touchesWater(districtSampler, tx, tz)) continue;
                    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
                        const next = districtSampler(tx + dx, tz + dz);
                        if (!next || next.level !== tile.level || touchesWater(districtSampler, tx + dx, tz + dz)) continue;
                        // Points along the shared edge, just inside the coarse tile.
                        const ex = dx > 0 ? tx + 1 : dx < 0 ? tx : undefined, ez = dz > 0 ? tz + 1 : dz < 0 ? tz : undefined;
                        const heights = Array.from({ length: SHORE_STEPS + 1 }, (_, i) => {
                            const t = Math.min(i / SHORE_STEPS, 1 - 1e-4);
                            return groundHeight(districtSampler, (ex ?? tx + t) + dx * 1e-4, (ez ?? tz + t) + dz * 1e-4);
                        });
                        // The coarse tile draws its edge as straight segments; the shore tile must agree, so the heights fall on a line.
                        for (let i = 1; i < SHORE_STEPS; i++) expect(heights[i - 1]! - 2 * heights[i]! + heights[i + 1]!).toBeCloseTo(0, 3);
                        edges++;
                    }
                }
            }
        }
        expect(edges).toBeGreaterThan(0);
    });
});
