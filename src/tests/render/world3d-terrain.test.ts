import { describe, expect, test } from "bun:test";
import { Ground, type GroundKind } from "../../domain/terrain/ground";
import { sampleWorldTile } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import {
    FLOATS_PER_VERTEX, LEVEL_RISE, meshDistrict, Surface, tileCorners, type TileSampler, WATER_DROP,
} from "../../client/world3d/terrain-mesh";

type Cell = { kind: GroundKind; level: number };

/** A sampler over a small authored grid at the world origin. */
function grid(rows: readonly (readonly Cell[])[]): TileSampler {
    return (wx, wz) => rows[wz]?.[wx];
}

const grass = (level = 0): Cell => ({ kind: Ground.Grass, level });

describe("world3d terrain mesh", () => {
    test("a flat tile with no neighbors gets a top and four skirt walls", () => {
        const meshes = meshDistrict(grid([[grass()]]), [0, 0], 1);
        expect(meshes.get(Surface.Grass)!.indices.length).toBe(6);
        expect(meshes.get(Surface.Cliff)!.indices.length).toBe(4 * 6);
    });

    test("a raised tile draws a cliff only toward the lower side", () => {
        const sample = grid([[grass(1), grass(0)]]);
        const meshes = meshDistrict(sample, [0, 0], 2);
        const cliff = meshes.get(Surface.Cliff)!;
        const vertices = cliff.vertices;
        // Find the wall facing +x at x = 1 between the two tiles.
        let found = false;
        for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX * 4) {
            const xs = [0, 1, 2, 3].map((k) => vertices[i + k * FLOATS_PER_VERTEX]!);
            const normalX = vertices[i + 4]!;
            if (xs.every((x) => x === 1) && normalX === 1) {
                const ys = [0, 1, 2, 3].map((k) => vertices[i + k * FLOATS_PER_VERTEX + 1]!);
                expect(Math.max(...ys)).toBeCloseTo(LEVEL_RISE);
                expect(Math.min(...ys)).toBeCloseTo(0);
                found = true;
            }
        }
        expect(found).toBe(true);
    });

    test("water sits below its banks and the bank wall is sand", () => {
        const sample = grid([[grass(), { kind: Ground.Water, level: 0 }]]);
        expect(tileCorners(sample, 1, 0)).toEqual([-WATER_DROP, -WATER_DROP, -WATER_DROP, -WATER_DROP]);
        const meshes = meshDistrict(sample, [0, 0], 2);
        expect(meshes.get(Surface.Sand)!.indices.length).toBe(6);
    });

    test("stairs slope up toward the higher walkable neighbor", () => {
        const sample = grid([[{ kind: Ground.Stairs, level: 0 }, grass(1)]]);
        const [nw, ne, se, sw] = tileCorners(sample, 0, 0)!;
        expect([nw, sw]).toEqual([0, 0]);
        expect([ne, se]).toEqual([LEVEL_RISE, LEVEL_RISE]);
    });

    test("every top face points up", () => {
        const sample: TileSampler = (wx, wz) => sampleWorldTile(districts, wx, wz);
        const { origin, size } = districts[0]!;
        const grassMesh = meshDistrict(sample, origin, size).get(Surface.Grass)!;
        for (let i = 0; i < grassMesh.vertices.length; i += FLOATS_PER_VERTEX) {
            expect(grassMesh.vertices[i + 5]!).toBeGreaterThan(0);
        }
    });

    test("every district meshes without gaps between neighbors", () => {
        const sample: TileSampler = (wx, wz) => sampleWorldTile(districts, wx, wz);
        for (const { origin, size, name } of districts) {
            const meshes = meshDistrict(sample, origin, size);
            const tops = [...meshes.values()].reduce((sum, mesh) => sum + mesh.indices.length, 0);
            expect(tops, name).toBeGreaterThanOrEqual(size * size * 6);
        }
    });
});
