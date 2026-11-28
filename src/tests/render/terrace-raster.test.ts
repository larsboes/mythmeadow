import { expect, test } from "bun:test";
import { districtCanvasSize, projectWorld } from "../../client/render/scene/projection";
import { outlineOf } from "../../client/render/scene/terrace-geometry";
import { terraceLevels } from "../../client/render/scene/terrace-pass";
import { terraceRasterBounds } from "../../client/render/scene/terrace-raster";
import { Zone } from "../../domain/map";
import { districts } from "../../domain/valley-map";

const area = ({ width, height }: { width: number; height: number }) => width * height;

test("flat districts still transfer a single full-sized bitmap at the original offset", () => {
    const { width, height, pad } = districtCanvasSize(districts[Zone.Farm]!.size);
    const [flat] = terraceLevels(Zone.Farm);
    expect(terraceRasterBounds(Zone.Farm, flat!)).toEqual({ ground: { x: -pad, y: 0, width, height } });
});

test("terrace crops keep the base diamond and column outlines at their original coordinates", () => {
    for (const zone of [Zone.LanternReach, Zone.FrostpeakPass, Zone.SuncrestRidge]) {
        const { size } = districts[zone]!;
        const { width, height, pad } = districtCanvasSize(size);
        let croppedPixels = 0, fullPixels = 0;
        for (const tier of terraceLevels(zone)) {
            const { ground, overlay } = terraceRasterBounds(zone, tier);
            if (!overlay) throw new Error("Terraced districts must have overlays");
            for (const { x, y, width: w, height: h } of [ground, overlay]) {
                expect([x, y, w, h].every(Number.isInteger)).toBe(true);
                expect(x >= -pad && x + w <= width - pad).toBe(true);
                expect(y >= 0 && y + h <= height).toBe(true);
            }
            const contains = (bounds: typeof ground) => ([x, y]: readonly [number, number]) =>
                x >= bounds.x && x < bounds.x + bounds.width && y >= bounds.y && y < bounds.y + bounds.height;
            const state = { zone, localProjection: true };
            const outline = tier.columns!.flatMap(([x, z]) => outlineOf(state, x, z));
            expect(outline.every(contains(overlay))).toBe(true);
            if (tier.level > 0) expect(ground).toEqual(overlay);
            else {
                const corners = [[0, 0], [0, size], [size, 0], [size, size]] as const;
                expect(corners.map(([x, z]) => projectWorld(x, z)).every(contains(ground))).toBe(true);
            }
            croppedPixels += area(ground) + area(overlay);
            fullPixels += 2 * width * height;
        }
        expect(croppedPixels).toBeLessThan(fullPixels);
    }
});
