import { expect, test } from "bun:test";
import { Zone } from "../../domain/map";
import { districtTheme } from "../../client/render/scene/district-themes";
import { shoreline } from "../../client/render/scene/shoreline";

function area(loops: ReturnType<typeof shoreline>) {
    return loops.flat().reduce((total, { from: [x, z], to: [u, v] }) => total + (x * v - u * z) / 2, 0);
}

test("the cached lake outline represents the map's exact water cells, including under bridges", () => {
    for (const zone of [Zone.Willowbank, Zone.LanternReach, Zone.Mistwood]) {
        const { size, water } = districtTheme(zone);
        let wet = 0;
        for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (water(x, z)) wet++;
        const loops = shoreline(size, water);
        expect(area(loops)).toBe(wet);
        for (const loop of loops) for (const [i, edge] of loop.entries()) {
            expect(edge.to).toEqual(loop[(i + 1) % loop.length]!.from);
        }
    }
});

test("pools sharing a corner remain separate and an island cuts a hole", () => {
    const pools = shoreline(2, (x, z) => x === z);
    expect(pools).toHaveLength(2);
    expect(area(pools)).toBe(2);
    const island = shoreline(3, (x, z) => x !== 1 || z !== 1);
    expect(island).toHaveLength(2);
    expect(area(island)).toBe(8);
});
