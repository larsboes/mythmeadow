import { describe, expect, test } from "bun:test";
import { COTTAGE, Zone } from "../../domain/map";
import { districts, worldTile } from "../../domain/valley-map";
import { DetailKind, districtDetail } from "../../client/world3d/detail";
import { districtSampler, meshDistrictWithVerge } from "../../client/world3d/district-meshes";
import { groundShade } from "../../client/world3d/ground-shade";
import { qualityTiers } from "../../client/world3d/quality";
import { Surface } from "../../client/world3d/terrain-mesh";

describe("world3d ground shade", () => {
    test("only the tier without ambient occlusion bakes the ground shade", () => {
        for (const tier of Object.values(qualityTiers)) expect(tier.groundShade).toBe(!tier.ambientOcclusion);
    });

    test("the shade darkens beside the farm cottage and at a trunk, and leaves open ground alone", () => {
        const farm = groundShade(Zone.Farm, districtSampler);
        const [cx, cz] = worldTile(Zone.Farm, COTTAGE.x + COTTAGE.width / 2, COTTAGE.z + COTTAGE.depth / 2);
        const wall = cx + COTTAGE.width / 2;
        expect(farm(wall + 0.05, cz)).toBeLessThan(0.7);
        expect(farm(wall + 0.4, cz)).toBeGreaterThan(farm(wall + 0.05, cz));
        const trunk = districtDetail(districts[Zone.Farm]!, districtSampler).find(({ kind }) => kind === DetailKind.TreeTrunk)!;
        expect(farm(trunk.x + 0.1, trunk.z)).toBeLessThan(0.8);
        const { origin: [ox, oz], size } = districts[Zone.Farm]!;
        let open = 0;
        for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (farm(ox + x + 0.5, oz + z + 0.5) === 1) open++;
        expect(open).toBeGreaterThan(size * size / 2);
    });

    test("a shaded district keeps its geometry and water, and only darkens the ground colors", () => {
        for (const zone of [Zone.Farm, Zone.Willowbank]) {
            const plain = meshDistrictWithVerge(zone);
            const shaded = meshDistrictWithVerge(zone, true);
            expect(shaded.length).toBe(plain.length);
            let darker = 0;
            for (const [i, part] of shaded.entries()) {
                const before = plain[i]!;
                expect(part.vertices).toEqual(before.vertices);
                expect(part.indices).toEqual(before.indices);
                if (part.surface !== Surface.Ground) {
                    expect(part.color).toEqual(before.color);
                    continue;
                }
                for (let c = 0; c < part.color!.length; c++) {
                    expect(part.color![c]!).toBeLessThanOrEqual(before.color![c]!);
                    if (part.color![c]! < before.color![c]!) darker++;
                }
            }
            expect(darker, districts[zone]!.name).toBeGreaterThan(0);
        }
    });
});
