import { districtTile } from "../valley-map";
import type { GroundKind } from "./ground";

export const WORLD_CHUNK_SIZE = 16;

export interface WorldChunkCoord {
    readonly cx: number;
    readonly cz: number;
}

export interface WorldTileSample {
    readonly zone: number;
    readonly lx: number;
    readonly lz: number;
    readonly kind: GroundKind;
    readonly level: number;
}

/** Map a world tile coordinate to its uniform 16x16 world-space chunk coordinate. */
export function worldChunkOf(wx: number, wz: number): WorldChunkCoord {
    return {
        cx: Math.floor(wx / WORLD_CHUNK_SIZE),
        cz: Math.floor(wz / WORLD_CHUNK_SIZE),
    };
}

/** Unique string key for a world-space chunk coordinate. */
export function worldChunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
}

/** Sample any world tile seamlessly across district boundaries. */
export function sampleWorldTile(
    regions: readonly { terrain: { kind(x: number, z: number): GroundKind | undefined; level(x: number, z: number): number } }[],
    wx: number,
    wz: number,
): WorldTileSample | undefined {
    const pos = districtTile(wx, wz);
    if (!pos) return undefined;
    const region = regions[pos.zone];
    const kind = region?.terrain.kind(pos.x, pos.z);
    if (!region || kind === undefined) return undefined;
    return {
        zone: pos.zone,
        lx: pos.x,
        lz: pos.z,
        kind,
        level: region.terrain.level(pos.x, pos.z),
    };
}

/** Return all districts whose footprint overlaps a 16x16 world-space chunk (with optional halo). */
export function districtsInChunk(
    regions: readonly { readonly origin: readonly [number, number]; readonly size: number }[],
    cx: number,
    cz: number,
    halo = 1,
): number[] {
    const minX = cx * WORLD_CHUNK_SIZE - halo;
    const minZ = cz * WORLD_CHUNK_SIZE - halo;
    const maxX = (cx + 1) * WORLD_CHUNK_SIZE + halo;
    const maxZ = (cz + 1) * WORLD_CHUNK_SIZE + halo;
    const result: number[] = [];
    for (let zone = 0; zone < regions.length; zone++) {
        const { origin: [ox, oz], size } = regions[zone]!;
        if (ox < maxX && ox + size > minX && oz < maxZ && oz + size > minZ) result.push(zone);
    }
    return result;
}

/** Return chunk coordinates around a world tile, sorted nearest-first for priority streaming. */
export function activeChunkRing(centerWx: number, centerWz: number, radiusChunks: number): WorldChunkCoord[] {
    const center = worldChunkOf(centerWx, centerWz);
    const list: { cx: number; cz: number; dist: number }[] = [];
    for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
        for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
            list.push({ cx: center.cx + dx, cz: center.cz + dz, dist: dx * dx + dz * dz });
        }
    }
    list.sort((a, b) => a.dist - b.dist);
    return list.map(({ cx, cz }) => ({ cx, cz }));
}
