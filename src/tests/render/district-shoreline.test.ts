import { expect, test } from "bun:test";
import { Zone } from "../../domain/map";
import { deckAxis } from "../../client/render/scene/district-ground";
import { districtTheme } from "../../client/render/scene/district-themes";
import { openWaterColor, shoreline } from "../../client/render/scene/shoreline";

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

test("Clover Hollow's single-tile bridge follows the road across the channel", () => {
    expect(deckAxis(districtTheme(Zone.CloverHollow), 8, 9)).toBe("z");
    expect(deckAxis(districtTheme(Zone.Coast), 6, 21)).toBe("z");
});

test("Saltmarrow's sea boundary closes the fill but does not become a foam bank", () => {
    const { size, water } = districtTheme(Zone.Coast);
    const edges = shoreline(size, water).flat();
    const south = edges.filter(({ from, to }) => from[1] === size && to[1] === size);
    expect(south).toHaveLength(size);
    expect(south.filter((edge) => openWaterColor(Zone.Coast, edge)).length).toBeGreaterThan(size / 2);
    // The south-east end borders actual land and must keep its bank.
    expect(south.some((edge) => !openWaterColor(Zone.Coast, edge))).toBe(true);
    expect(edges.some((edge) => !edge.outer && !openWaterColor(Zone.Coast, edge))).toBe(true);
});

test("pools sharing a corner remain separate and an island cuts a hole", () => {
    const pools = shoreline(2, (x, z) => x === z);
    expect(pools).toHaveLength(2);
    expect(area(pools)).toBe(2);
    const island = shoreline(3, (x, z) => x !== 1 || z !== 1);
    expect(island).toHaveLength(2);
    expect(area(island)).toBe(8);
});
