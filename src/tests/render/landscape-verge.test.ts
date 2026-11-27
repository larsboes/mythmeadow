import { expect, test } from "bun:test";
import { FARM_GATE, TRAIL_GATE, Zone } from "../../domain/map";
import { districtTile, districts } from "../../domain/valley-map";
import { districtEdges } from "../../client/render/scene/landscape-verge";

test("verges cover exposed sides without blocking the Home Farm road or any shared border", () => {
    for (const [zone, { origin: [x, z], size }] of districts.entries()) {
        const edges = districtEdges(zone);
        expect(edges.reduce((length, edge) => length + edge.length, 0)).toBe(size * 4);
        for (const { start, along, outward, shared, length } of edges) {
            for (let i = .5; i < length; i++) {
                const edgeX = x + start[0] + i * along[0], edgeZ = z + start[1] + i * along[1];
                expect(districtTile(Math.floor(edgeX + outward[0] * .1), Math.floor(edgeZ + outward[1] * .1))?.zone !== undefined).toBe(shared);
                if (!shared) continue;
                const innerX = Math.floor(edgeX - outward[0] * .1) - x;
                const innerZ = Math.floor(edgeZ - outward[1] * .1) - z;
                if (zone === Zone.Farm && innerX === FARM_GATE[0] && innerZ === FARM_GATE[1]) expect(outward).toEqual([0, 1]);
                if (zone === Zone.Willowbank && innerX === TRAIL_GATE[0] && innerZ === TRAIL_GATE[1]) expect(outward).toEqual([0, -1]);
            }
        }
    }
});
