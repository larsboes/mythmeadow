import { describe, expect, test } from "bun:test";
import { WORLD_CHUNK_SIZE } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import { detailBudget, DetailKind, districtDetail } from "../../client/world3d/detail";
import { detailShapes } from "../../client/world3d/detail-shapes";
import { districtSampler } from "../../client/world3d/district-meshes";
import { meshDistrict, meshDistrictParts } from "../../client/world3d/terrain-mesh";

describe("world3d detail", () => {
    test("generators are deterministic per district", () => {
        for (const region of districts) {
            expect(districtDetail(region, districtSampler)).toEqual(districtDetail(region, districtSampler));
        }
    });

    test("every district stays inside the per-kind budget", () => {
        for (const region of districts) {
            const counts = new Map<number, number>();
            for (const { kind } of districtDetail(region, districtSampler)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
            for (const [kind, count] of counts) expect(count, `${region.name} kind ${kind}`).toBeLessThanOrEqual(detailBudget[kind as DetailKind]);
        }
    });

    test("every detail kind has a shape and at least one look", () => {
        for (const kind of Object.values(DetailKind)) expect(detailShapes[kind].looks.length).toBeGreaterThan(0);
    });

    test("detail stands inside its own district", () => {
        for (const region of districts) {
            const [ox, oz] = region.origin;
            for (const piece of districtDetail(region, districtSampler)) {
                expect(piece.x, region.name).toBeGreaterThanOrEqual(ox - 1);
                expect(piece.x, region.name).toBeLessThanOrEqual(ox + region.size + 1);
                expect(piece.z, region.name).toBeGreaterThanOrEqual(oz - 1);
                expect(piece.z, region.name).toBeLessThanOrEqual(oz + region.size + 1);
            }
        }
    });

    test("chunked parts hold the same geometry as the whole-district mesh", () => {
        for (const { origin, size, name } of districts) {
            const whole = [...meshDistrict(districtSampler, origin, size).values()].reduce((sum, mesh) => sum + mesh.indices.length, 0);
            const parts = meshDistrictParts(districtSampler, origin, size, WORLD_CHUNK_SIZE);
            expect(parts.reduce((sum, part) => sum + part.indices.length, 0), name).toBe(whole);
            for (const { chunk } of parts) {
                const [cx, cz] = chunk.split(",").map(Number);
                expect(Math.abs(cx! % WORLD_CHUNK_SIZE), name).toBe(0);
                expect(Math.abs(cz! % WORLD_CHUNK_SIZE), name).toBe(0);
            }
        }
    });
});
