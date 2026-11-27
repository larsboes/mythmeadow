import type { Tile } from "../../../domain/map";
import { districts, districtTile } from "../../../domain/valley-map";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, SX, SY, type SceneState } from "./projection";

export type EdgeRun = { start: Tile; along: Tile; outward: Tile; length: number; shared: boolean };

/** Find exposed edge runs in tile space; adjoining land gets a blended seam instead of a verge. */
function classifyEdges(district: number): EdgeRun[] {
    const { origin: [ox, oz], size } = districts[district]!;
    const sides = [
        [[0, 0], [1, 0], [0, -1]], [[size, 0], [0, 1], [1, 0]],
        [[size, size], [-1, 0], [0, 1]], [[0, size], [0, -1], [-1, 0]],
    ] as const;
    const runs: EdgeRun[] = [];
    for (const [origin, along, outward] of sides) {
        const [x, z] = origin, [dx, dz] = along, [nx, nz] = outward;
        const sharedAt = (i: number) => districtTile(
            Math.floor(ox + x + dx * (i + .5) + nx * .1), Math.floor(oz + z + dz * (i + .5) + nz * .1),
        ) !== undefined;
        let index = 0;
        while (index < size) {
            const shared = sharedAt(index);
            let end = index + 1;
            while (end < size && sharedAt(end) === shared) end++;
            runs.push({ start: [x + dx * index, z + dz * index], along, outward, length: end - index, shared });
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

function edgeTransform(ctx: CanvasRenderingContext2D, state: SceneState, { start, along, outward }: EdgeRun) {
    const [x, y] = projectTile(state, ...start);
    ctx.transform((along[0] - along[1]) * SX, (along[0] + along[1]) * SY,
        (outward[0] - outward[1]) * SX, (outward[0] + outward[1]) * SY, x, y);
}

/** Draw the verge into the same meadow before tracks and water are painted over it. */
export function paintMeadowSeams(ctx: CanvasRenderingContext2D, state: SceneState, grass: string) {
    const random = farmArtRandom(9137 + state.zone * 97);
    for (const run of districtEdges(state.zone)) {
        ctx.save();
        edgeTransform(ctx, state, run);
        const reach = run.shared ? -2.8 : -1.1;
        const blend = ctx.createLinearGradient(0, 0, 0, reach);
        blend.addColorStop(0, run.shared ? "#7d9968e0" : grass);
        blend.addColorStop(.55, run.shared ? "#7d996866" : grass + "66");
        blend.addColorStop(1, run.shared ? "#7d996800" : grass + "00");
        ctx.fillStyle = blend;
        ctx.fillRect(0, reach, run.length, -reach);
        ctx.restore();
        if (run.shared) {
            for (let i = .4; i < run.length - .4; i += .65 + random() * .75) {
                const [px, py] = projectTile(state, ...pointOnEdge(run, i, -.12 - random() * .55));
                ellipse(ctx, px, py, 6 + random() * 5, 2.5 + random() * 1.6, "#7d996858", (random() - .5) * .6);
            }
        }
    }
}