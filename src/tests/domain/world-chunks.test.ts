import { expect, test } from "bun:test";
import { activeChunkRing, districtsInChunk, sampleWorldTile, WORLD_CHUNK_SIZE, worldChunkKey, worldChunkOf } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";

test("worldChunkOf maps positive and negative world coordinates to uniform 16x16 chunks", () => {
    expect(WORLD_CHUNK_SIZE).toBe(16);
    expect(worldChunkOf(0, 0)).toEqual({ cx: 0, cz: 0 });
    expect(worldChunkOf(15, 15)).toEqual({ cx: 0, cz: 0 });
    expect(worldChunkOf(16, 0)).toEqual({ cx: 1, cz: 0 });
    expect(worldChunkOf(-1, -1)).toEqual({ cx: -1, cz: -1 });
    expect(worldChunkKey(1, -2)).toBe("1,-2");
});

test("sampleWorldTile resolves tiles seamlessly across district boundaries", () => {
    const farm = districts[0]!;
    const sample = sampleWorldTile(districts, farm.origin[0] + 2, farm.origin[1] + 3);
    expect(sample).toBeDefined();
    expect(sample!.zone).toBe(0);
    expect(sample!.lx).toBe(2);
    expect(sample!.lz).toBe(3);
    expect(sampleWorldTile(districts, -999, -999)).toBeUndefined();
});

test("activeChunkRing returns nearest-first chunks and districtsInChunk finds overlapping regions", () => {
    const ring = activeChunkRing(8, 8, 1);
    expect(ring.length).toBe(9);
    expect(ring[0]).toEqual({ cx: 0, cz: 0 });
    const overlap = districtsInChunk(districts, 0, 0);
    expect(overlap).toContain(0);
});
