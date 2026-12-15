import type { RasterContext } from "../sprite-pixels";
import type { Tile } from "../../../domain/map";
import { districts, districtTile, neighborTile } from "../../../domain/valley-map";
import { isEnclosedGap } from "../../../domain/world-gaps";
import { districtGrassMid } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, SX, SY, type Projector } from "./projection";

/** `gap` marks an unshared run that faces an enclosed gap between districts, not the end of the valley. */
export type EdgeRun = { start: Tile; along: Tile; outward: Tile; length: number; shared: boolean; gap: boolean; neighbor?: number };

/** Blend two `#rrggbb` colors by `t` in `[0, 1]`. */
export function mixHex(a: string, b: string, t = 0.5): string {
    const pa = parseInt(a.slice(1, 7), 16);
    const pb = parseInt(b.slice(1, 7), 16);
    const r = Math.round(((pa >> 16) & 0xff) * (1 - t) + ((pb >> 16) & 0xff) * t);
    const g = Math.round(((pa >> 8) & 0xff) * (1 - t) + ((pb >> 8) & 0xff) * t);
    const bl = Math.round((pa & 0xff) * (1 - t) + (pb & 0xff) * t);
    return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

/** Find exposed and shared edge runs in tile space, split by neighboring district for smooth biome blending. */
function classifyEdges(district: number): EdgeRun[] {
    const { origin: [ox, oz], size } = districts[district]!;
    const sides = [
        [[0, 0], [1, 0], [0, -1]], [[size, 0], [0, 1], [1, 0]],
        [[size, size], [-1, 0], [0, 1]], [[0, size], [0, -1], [-1, 0]],
    ] as const;
    const runs: EdgeRun[] = [];
    for (const [origin, along, outward] of sides) {
        const [x, z] = origin, [dx, dz] = along, [nx, nz] = outward;
        const outside = (i: number) => [Math.floor(ox + x + dx * (i + .5) + nx * .1), Math.floor(oz + z + dz * (i + .5) + nz * .1)] as const;
        // A neighboring zone, -1 for an enclosed gap, or undefined at the end of the valley.
        const neighborAt = (i: number) => districtTile(...outside(i))?.zone ?? (isEnclosedGap(...outside(i)) ? -1 : undefined);
        let index = 0;
        while (index < size) {
            const key = neighborAt(index);
            let end = index + 1;
            while (end < size && neighborAt(end) === key) end++;
            const neighbor = key === -1 ? undefined : key;
            runs.push({ start: [x + dx * index, z + dz * index], along, outward, length: end - index,
                shared: neighbor !== undefined, gap: key === -1, neighbor });
            index = end;
        }
    }
    return runs;
}

const edgeRuns = districts.map((_, id) => classifyEdges(id));

/** Return the contiguous shared and exposed runs around a district, in local tile coordinates. */
export function districtEdges(district: number): readonly EdgeRun[] {
    return edgeRuns[district]!;
}

export function pointOnEdge({ start, along, outward }: EdgeRun, distance: number, offset: number): Tile {
    return [start[0] + along[0] * distance + outward[0] * offset, start[1] + along[1] * distance + outward[1] * offset];
}

function drySeam(state: Projector, run: EdgeRun, i: number) {
    const [px, pz] = pointOnEdge(run, i + .5, -.5);
    const x = Math.floor(px), z = Math.floor(pz);
    const across = neighborTile({ zone: state.zone, x, z }, ...run.outward);
    if (!across) return false;
    const local = districts[state.zone]!.terrain, remote = districts[across.zone]!.terrain;
    return local.level(x, z) === remote.level(across.x, across.z) &&
        !local.is(x, z, "water") && !remote.is(across.x, across.z, "water") &&
        !local.is(x, z, "route") && !remote.is(across.x, across.z, "route");
}

function edgeTransform(ctx: RasterContext, state: Projector, { start, along, outward }: EdgeRun) {
    const [x, y] = projectTile(state, ...start);
    ctx.transform((along[0] - along[1]) * SX, (along[0] + along[1]) * SY,
        (outward[0] - outward[1]) * SX, (outward[0] + outward[1]) * SY, x, y);
}

/** Smoothly feather shared borders toward the neighbor's exact mid-grass hue so biome transitions feel gradual. */
export function paintMeadowSeams(ctx: RasterContext, state: Projector, grass: string) {
    const random = farmArtRandom(9137 + state.zone * 97);
    for (const run of districtEdges(state.zone)) {
        const target = run.neighbor !== undefined ? mixHex(grass, districtGrassMid(run.neighbor), 0.5) : grass;
        ctx.save();
        edgeTransform(ctx, state, run);
        const reach = run.shared ? -5.2 : -1.2;
        const blend = ctx.createLinearGradient(0, 0, 0, reach);
        blend.addColorStop(0, target);
        blend.addColorStop(.38, target + (run.shared ? "98" : "77"));
        blend.addColorStop(.72, target + (run.shared ? "38" : "22"));
        blend.addColorStop(1, target + "00");
        ctx.fillStyle = blend;
        ctx.fillRect(0, reach, run.length, -reach);
        if (run.shared) {
            // Adjacent antialiased chunk edges can leave a subpixel sliver of backdrop between them.
            // Overlap just the matching dry ground; water, paths and cliffs own their own edges.
            ctx.fillStyle = target;
            for (let i = 0; i < run.length; i++) {
                if (drySeam(state, run, i)) ctx.fillRect(i, -.015, 1, .055);
            }
        }
        ctx.restore();
        if (run.shared) {
            for (let i = .35; i < run.length - .35; i += .55 + random() * .65) {
                const depth = -.15 - random() * 2.1;
                const [px, py] = projectTile(state, ...pointOnEdge(run, i, depth));
                ellipse(ctx, px, py, 9 + random() * 8, 3.5 + random() * 2.5, target + "44", (random() - .5) * .6);
            }
        }
    }
}
