import { describe, expect, test } from "bun:test";
import { WORLD_CHUNK_SIZE } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import { DetailKind, detailLimit, districtDetail } from "../../client/world3d/detail";
import { Ground } from "../../domain/terrain/ground";
import { groundTones } from "../../client/world3d/ground-tones";
import { detailShapes, SHAPE_TRIANGLES } from "../../client/world3d/detail-shapes";
import { districtSampler } from "../../client/world3d/district-meshes";
import { meshDistrict, meshDistrictParts } from "../../client/world3d/district-parts";
import { FLOATS_PER_VERTEX, LEVEL_RISE } from "../../client/world3d/terrain-mesh";
import { Zone } from "../../domain/map";
import { CANOPY, ownerOf, VERGE, vergeTile } from "../../client/world3d/verge";
import { gardenBeds, laneStyle, trailWear } from "../../client/world3d/district-dress";
import { willowParcels } from "../../domain/willowbank";

/** The kinds that stand on a trunk as a tree's top. */
const treeTops: ReadonlySet<DetailKind> = new Set([DetailKind.TreeCrown, DetailKind.Pine, DetailKind.SnowPine, DetailKind.Willow, DetailKind.Orchard]);

describe("world3d detail", () => {
    test("each district has its own meadow tones, including the two ends of the first crossing", () => {
        const palettes = districts.map((_, zone) => groundTones(Ground.Grass, zone));
        expect(new Set(palettes.map(pair => pair.flat().join(","))).size).toBe(districts.length);
    });

    test("generators are deterministic per district", () => {
        for (const region of districts) {
            expect(districtDetail(region, districtSampler)).toEqual(districtDetail(region, districtSampler));
        }
    });

    test("every district stays inside the per-kind budget", () => {
        for (const region of districts) {
            const counts = new Map<number, number>();
            for (const { kind } of districtDetail(region, districtSampler)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
            for (const [kind, count] of counts) expect(count, `${region.name} kind ${kind}`).toBeLessThanOrEqual(detailLimit(kind as DetailKind, region.size));
        }
    });

    test("limits grow with the district, so a larger district keeps its density", () => {
        for (const kind of Object.values(DetailKind)) expect(detailLimit(kind, 36)).toBeGreaterThan(detailLimit(kind, 24));
    });

    test("no district reaches a limit, so the limits leave room for larger districts", () => {
        for (const region of districts) {
            const counts = new Map<number, number>();
            for (const { kind } of districtDetail(region, districtSampler)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
            for (const [kind, count] of counts) expect(count, `${region.name} kind ${kind}`).toBeLessThan(detailLimit(kind as DetailKind, region.size));
        }
    });

    test("every shape variant stays within the triangle limit", () => {
        for (const kind of Object.values(DetailKind)) {
            const shape = detailShapes[kind];
            for (let form = 0; form < (shape.variants ?? 1); form++) {
                expect(shape.build(form).indices.length / 3, `${shape.mesh} ${form}`).toBeLessThanOrEqual(SHAPE_TRIANGLES);
            }
        }
    });

    test("every waterfall gets a falling sheet and foam where it lands", () => {
        for (const region of districts) {
            const pieces = districtDetail(region, districtSampler);
            const sheets = pieces.filter(({ kind }) => kind === DetailKind.Fall), foam = pieces.filter(({ kind }) => kind === DetailKind.Foam);
            expect(sheets.length, region.name).toBe(region.falls.length);
            expect(foam.length, region.name).toBe(region.falls.length);
            for (const [i, { drop }] of region.falls.entries()) expect(sheets[i]!.scale[1], region.name).toBeGreaterThanOrEqual(drop * LEVEL_RISE);
        }
    });

    test("every detail kind has a shape and at least one look", () => {
        for (const kind of Object.values(DetailKind)) expect(detailShapes[kind].looks.length).toBeGreaterThan(0);
    });

    test("every shape variant winds its faces outward, the side Shallot draws", () => {
        for (const kind of Object.values(DetailKind)) {
            const shape = detailShapes[kind];
            for (let form = 0; form < (shape.variants ?? 1); form++) {
                const { vertices, indices } = shape.build(form);
                let outward = 0;
                for (let t = 0; t < indices.length; t += 3) {
                    const p = [0, 1, 2].map((k) => indices[t + k]! * FLOATS_PER_VERTEX);
                    const at = (o: number, axis: number) => vertices[o + axis]!;
                    const u = [0, 1, 2].map((a) => at(p[1]!, a) - at(p[0]!, a));
                    const v = [0, 1, 2].map((a) => at(p[2]!, a) - at(p[0]!, a));
                    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
                    if (n[0]! * at(p[0]!, 4) + n[1]! * at(p[0]!, 5) + n[2]! * at(p[0]!, 6) >= 0) outward++;
                }
                expect(outward, `${shape.mesh} ${form}`).toBe(indices.length / 3);
            }
        }
    });

    test("detail stands in its own district or in the forest it owns around it", () => {
        const reach = VERGE + CANOPY + 4;
        for (const [zone, region] of districts.entries()) {
            const [ox, oz] = region.origin;
            for (const piece of districtDetail(region, districtSampler)) {
                expect(piece.x, region.name).toBeGreaterThanOrEqual(ox - reach);
                expect(piece.x, region.name).toBeLessThanOrEqual(ox + region.size + reach);
                expect(piece.z, region.name).toBeGreaterThanOrEqual(oz - reach);
                expect(piece.z, region.name).toBeLessThanOrEqual(oz + region.size + reach);
                // Trees have no slack: one may never stand on a tile that another district draws.
                if (piece.kind === DetailKind.TreeTrunk) expect(ownerOf(Math.floor(piece.x), Math.floor(piece.z)), region.name).toBe(zone);
            }
        }
    });

    test("every verge tile has one owner and continues a border level", () => {
        for (const [zone, { origin: [ox, oz], size, terrain }] of districts.entries()) {
            for (let i = 0; i < size; i++) {
                const outside = vergeTile(ox - 1, oz + i);
                if (!outside || outside.zone !== zone) continue;
                expect(outside.level).toBe(terrain.level(0, i));
            }
        }
        expect(vergeTile(-4096, -4096)).toBeUndefined();
        const [fx, fz] = districts[Zone.Farm]!.origin;
        expect(vergeTile(fx + 3, fz + 3)).toBeUndefined();
    });

    test("chunked parts hold the same geometry as the whole-district mesh", () => {
        for (const { origin, size, name } of districts) {
            const whole = meshDistrict(districtSampler, origin, size).reduce((sum, mesh) => sum + mesh.indices.length, 0);
            const parts = meshDistrictParts(districtSampler, origin, size, WORLD_CHUNK_SIZE);
            expect(parts.reduce((sum, part) => sum + part.indices.length, 0), name).toBe(whole);
            for (const { chunk } of parts) {
                const [cx, cz] = chunk.split(",").map(Number);
                expect(Math.abs(cx! % WORLD_CHUNK_SIZE), name).toBe(0);
                expect(Math.abs(cz! % WORLD_CHUNK_SIZE), name).toBe(0);
            }
        }
    });

    test("bridges lay flat planks at their level, and rope bridges at the span's level", () => {
        const farm = districtDetail(districts[Zone.Farm]!, districtSampler).filter(({ kind }) => kind === DetailKind.Plank);
        expect(farm.length).toBeGreaterThan(0);
        for (const region of districts) {
            const planks = districtDetail(region, districtSampler).filter(({ kind }) => kind === DetailKind.Plank);
            const [ox, oz] = region.origin;
            for (const span of region.spans) {
                const onSpan = planks.filter(({ x, z }) => {
                    const [run, cross] = span.axis === "x" ? [x - ox, z - oz] : [z - oz, x - ox];
                    return Math.floor(cross) === span.line && run > span.from + 1 && run < span.to;
                });
                expect(onSpan.length, region.name).toBe((span.to - span.from - 1) * 3);
                for (const plank of onSpan) expect(plank.y).toBeCloseTo(span.level * LEVEL_RISE + 0.05, 5);
            }
        }
    });

    test("every meadow tree has a trunk and a crown or conifer top that name it, so a felled tree can leave the scene", () => {
        for (const region of districts) {
            const named = districtDetail(region, districtSampler).filter(({ tree }) => tree !== undefined);
            for (const index of region.trees.keys()) {
                const [trunk, top, ...rest] = named.filter(({ tree }) => tree === index).map(({ kind }) => kind);
                expect(trunk, region.name).toBe(DetailKind.TreeTrunk);
                expect(treeTops.has(top!), region.name).toBe(true);
                expect(rest, region.name).toEqual([]);
            }
        }
    });

    test("every piece picks a look that its kind has", () => {
        for (const region of districts) {
            for (const { kind, variant } of districtDetail(region, districtSampler)) {
                expect(Number.isInteger(variant) && variant >= 0 && variant < detailShapes[kind].looks.length, `${region.name} kind ${kind} variant ${variant}`).toBe(true);
            }
        }
    });

    test("districts grow their own tree species", () => {
        const pieces = (zone: number) => districtDetail(districts[zone]!, districtSampler);
        const count = (zone: number, kind: DetailKind, variant?: number) =>
            pieces(zone).filter((piece) => piece.kind === kind && (variant === undefined || piece.variant === variant)).length;
        expect(count(Zone.Willowbank, DetailKind.Willow)).toBeGreaterThan(0);
        expect(count(Zone.OrchardUplands, DetailKind.Orchard)).toBeGreaterThan(0);
        expect(count(Zone.Farm, DetailKind.Willow) + count(Zone.Farm, DetailKind.Orchard)).toBe(0);
        // Birches stand on the pale trunk look.
        expect(count(Zone.SuncrestRidge, DetailKind.TreeTrunk, 1)).toBeGreaterThan(0);
        // An autumn district's own crowns come from its warm palette, never the farm's plain greens alone.
        const warm = pieces(Zone.SuncrestRidge).filter((piece) => piece.kind === DetailKind.TreeCrown && piece.tree !== undefined).map((piece) => piece.variant);
        expect(warm.some((look) => look === 8 || look === 9 || look === 3 || look === 4)).toBe(true);
    });

    test("Home Farm wears trails from the cottage door and edges its beds; Willowbank splits town and country lanes", () => {
        const [ox, oz] = districts[Zone.Farm]!.origin;
        const beds = gardenBeds(Zone.Farm);
        const [bx, bz] = [beds.reduce((s, [x]) => s + x, 0) / beds.length, beds.reduce((s, [, z]) => s + z, 0) / beds.length];
        expect(trailWear(ox + bx + 0.5, oz + bz + 0.5)).toBeCloseTo(1, 5);
        expect(trailWear(ox + 20.5, oz + 20.5)).toBe(0);
        const edging = districtDetail(districts[Zone.Farm]!, districtSampler).filter((piece) => piece.kind === DetailKind.Cobble &&
            beds.some(([x, z]) => piece.x > ox + x - 0.2 && piece.x < ox + x + 1.2 && piece.z > oz + z - 0.2 && piece.z < oz + z + 1.2));
        expect(edging.length).toBeGreaterThanOrEqual(beds.length * 2);
        const town = willowParcels.tailor.door, country = willowParcels.cottage.door;
        const [wx, wz] = districts[Zone.Willowbank]!.origin;
        expect(laneStyle(Zone.Willowbank, wx + town[0], wz + town[1])).toBe("town");
        expect(laneStyle(Zone.Willowbank, wx + country[0] + 1, wz + country[1])).toBe("country");
        expect(laneStyle(Zone.Farm, ox + 3, oz + 10)).toBeUndefined();
    });

    test("foam throws spray above the water where a fall lands", () => {
        const vertices = detailShapes[DetailKind.Foam].build(0).vertices;
        let top = 0;
        for (let i = 1; i < vertices.length; i += FLOATS_PER_VERTEX) top = Math.max(top, vertices[i]!);
        expect(top).toBeGreaterThan(0.3);
        expect(detailShapes[DetailKind.Fall].looks.every((look) => look.flows)).toBe(true);
    });
});
