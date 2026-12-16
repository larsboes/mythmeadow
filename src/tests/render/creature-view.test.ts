import { expect, test } from "bun:test";
import { species } from "../../domain/species";
import { creatures } from "../../client/render/creature-models";
import { paintCreature } from "../../client/render/creature-view";
import { createTestRasterContext } from "./raster-fixture";

test("every story form and species fits the sprite, including its outline and shiny palette", () => {
    const { ctx, readOutput } = createTestRasterContext(176, 192);
    const roster = new Set(species.map(row => row.key));
    for (const key of Object.keys(creatures)) {
        paintCreature(ctx, key, false);
        const { data, width, height } = readOutput()!;
        let opaque = 0, edge = 0;
        for (let i = 3; i < data.length; i += 4) {
            if (!data[i]) continue;
            const x = (i >> 2) % width;
            if (!x || x === width - 1 || i < 4 * width || i >= 4 * width * (height - 1)) edge++;
            if (data[i] === 255) opaque++;
        }
        expect(opaque, key).toBeGreaterThan(1000);
        expect(edge, key).toBe(0);
        if (!roster.has(key)) continue;
        paintCreature(ctx, key, true);
        const shiny = readOutput()!.data;
        expect(shiny.some((value, i) => value !== data[i]), key).toBeTrue();
        expect(shiny.every((value, i) => i % 4 !== 3 || value === data[i]), key).toBeTrue();
        paintCreature(ctx, key, false);
        expect(readOutput()!.data, key).toEqual(data);
    }
});
