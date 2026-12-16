import { describe, expect, test } from "bun:test";
import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { sampleWorldTile } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import { meshDistrict } from "../../client/world3d/district-parts";
import { GROUND_STEPS } from "../../client/world3d/ground-mesh";
import {
    FLOATS_PER_VERTEX, LEVEL_RISE, ROCK_ROW, ROCK_STOPS, SKIRT_BASE, Surface, tileCorners, type TileSampler, WATER_DROP,
} from "../../client/world3d/terrain-mesh";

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
        // Each skirt wall is a rock face: rows of facets between the stops along the tile edge.
        const facets = Math.round(-SKIRT_BASE / ROCK_ROW) * (ROCK_STOPS.length - 1);
        expect(part(parts, Surface.Cliff)!.indices.length).toBe(4 * facets * 6);
    });

    test("a tile inside uniform ground is one quad", () => {
        const field = Array.from({ length: 3 }, () => [grass(), grass(), grass()]);
        const ground = part(meshDistrict(grid(field), [1, 1], 1), Surface.Ground)!;
        expect(ground.indices.length).toBe(6);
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
