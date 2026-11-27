import {
    activeChunkRing, districtsInChunk, WORLD_CHUNK_SIZE, worldChunkOf, type WorldChunkCoord,
} from "../../../domain/terrain/world-chunks";
import { districts } from "../../../domain/valley-map";
import { OX, OY, projectWorld, SX, SY } from "./projection";

export type ChunkBounds = {
    readonly cx: number;
    readonly cz: number;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
};

/** Invert a Storybook screen/world-pixel point back to continuous world tile coordinates (wx, wz). */
export function unprojectWorld(px: number, py: number): [number, number] {
    const a = (px - OX) / SX;
    const b = (py - OY) / SY;
    return [(a + b) / 2, (b - a) / 2];
}

/** Exact world-pixel bounding box for a uniform 16x16 isometric world chunk (with terrace headroom). */
export function chunkScreenBounds(cx: number, cz: number): ChunkBounds {
    const wx = cx * WORLD_CHUNK_SIZE;
    const wz = cz * WORLD_CHUNK_SIZE;
    const [topX, topY] = projectWorld(wx, wz);
    const width = WORLD_CHUNK_SIZE * 2 * SX;
    const height = WORLD_CHUNK_SIZE * 2 * SY + 160;
    return {
        cx,
        cz,
        x: topX - WORLD_CHUNK_SIZE * SX,
        y: topY - 120,
        width,
        height,
    };
}

/** Return all uniform 16x16 world-space chunks intersecting the current camera viewport, nearest first. */
export function visibleWorldChunks(
    camX: number,
    camY: number,
    halfWidth: number,
    halfHeight: number,
): WorldChunkCoord[] {
    const corners: readonly [number, number][] = [
        [camX - halfWidth, camY - halfHeight],
        [camX + halfWidth, camY - halfHeight],
        [camX - halfWidth, camY + halfHeight],
        [camX + halfWidth, camY + halfHeight],
    ];
    let minCx = Infinity, maxCx = -Infinity, minCz = Infinity, maxCz = -Infinity;
    for (const [px, py] of corners) {
        const [wx, wz] = unprojectWorld(px, py);
        const { cx, cz } = worldChunkOf(wx, wz);
        if (cx < minCx) minCx = cx;
        if (cx > maxCx) maxCx = cx;
        if (cz < minCz) minCz = cz;
        if (cz > maxCz) maxCz = cz;
    }
    const [centerWx, centerWz] = unprojectWorld(camX, camY);
    const center = worldChunkOf(centerWx, centerWz);
    const chunks: { cx: number; cz: number; dist: number }[] = [];
    for (let cz = minCz - 1; cz <= maxCz + 1; cz++) {
        for (let cx = minCx - 1; cx <= maxCx + 1; cx++) {
            const b = chunkScreenBounds(cx, cz);
            if (b.x > camX + halfWidth || b.x + b.width < camX - halfWidth ||
                b.y > camY + halfHeight || b.y + b.height < camY - halfHeight) continue;
            const dx = cx - center.cx, dz = cz - center.cz;
            chunks.push({ cx, cz, dist: dx * dx + dz * dz });
        }
    }
    chunks.sort((a, b) => a.dist - b.dist);
    return chunks.map(({ cx, cz }) => ({ cx, cz }));
}

/**
 * Nearest-first district streaming list derived from the uniform 16x16 world-chunk ring
 * around a world tile `(wx, wz)`, independent of district dimensions.
 */
export function districtsForWorldRing(wx: number, wz: number, radiusChunks = 2): number[] {
    const seen = new Set<number>();
    const ordered: number[] = [];
    for (const { cx, cz } of activeChunkRing(wx, wz, radiusChunks)) {
        for (const zone of districtsInChunk(districts, cx, cz, 1)) {
            if (seen.has(zone)) continue;
            seen.add(zone);
            ordered.push(zone);
        }
    }
    return ordered;
}

/** Nearest-first districts overlapping the live isometric camera viewport via 16x16 world chunks. */
export function districtsForCamera(
    camX: number,
    camY: number,
    halfWidth: number,
    halfHeight: number,
): number[] {
    const seen = new Set<number>();
    const ordered: number[] = [];
    for (const { cx, cz } of visibleWorldChunks(camX, camY, halfWidth, halfHeight)) {
        for (const zone of districtsInChunk(districts, cx, cz, 1)) {
            if (seen.has(zone)) continue;
            seen.add(zone);
            ordered.push(zone);
        }
    }
    return ordered;
}
