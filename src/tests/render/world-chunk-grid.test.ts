import { expect, test } from "bun:test";
import { Zone } from "../../domain/zone";
import { HEIGHT, projectWorld, WIDTH } from "../../client/render/scene/projection";
import {
    chunkScreenBounds, districtsForCamera, districtsForWorldRing, unprojectWorld, visibleWorldChunks,
} from "../../client/render/scene/world-chunk-grid";

test("unprojectWorld inverts projectWorld accurately across positive and negative coordinates", () => {
    for (const [wx, wz] of [[0, 0], [12, 18], [-15, 28], [24, -30]] as const) {
        const [px, py] = projectWorld(wx, wz);
        const [rx, rz] = unprojectWorld(px, py);
        expect(rx).toBeCloseTo(wx, 6);
        expect(rz).toBeCloseTo(wz, 6);
    }
});

test("visibleWorldChunks and districtsForCamera resolve uniform 16x16 chunks around the viewport", () => {
    const [camX, camY] = projectWorld(6, 24); // Home Farm / Willowbank seam
    const chunks = visibleWorldChunks(camX, camY, WIDTH / 2, HEIGHT / 2);
    expect(chunks.length).toBeGreaterThan(0);
    const bounds = chunkScreenBounds(chunks[0]!.cx, chunks[0]!.cz);
    expect(bounds.width).toBeGreaterThan(0);
    expect(bounds.height).toBeGreaterThan(0);

    const visibleDistricts = districtsForCamera(camX, camY, WIDTH / 2, HEIGHT / 2);
    expect(visibleDistricts).toContain(Zone.Farm);
    expect(visibleDistricts).toContain(Zone.Willowbank);
});

test("districtsForWorldRing prioritizes nearest districts from any world tile", () => {
    const ring = districtsForWorldRing(6, 24, 2);
    expect(ring).toContain(Zone.Farm);
    expect(ring).toContain(Zone.Willowbank);
});
