import type { Tile } from "../../../domain/map";
import { type TerrainLayer } from "./scenery";
import { districts, districtTile } from "../../../domain/valley-map";
import { farmArtRandom } from "./farm-scatter";
import { addPlant } from "./foliage";
import { ellipse, projectTile, SX, SY, type SceneState } from "./projection";

type EdgeRun = { start: Tile; along: Tile; outward: Tile; length: number; shared: boolean };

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

function pointOnEdge({ start, along, outward }: EdgeRun, distance: number, offset: number): Tile {
    return [start[0] + along[0] * distance + outward[0] * offset, start[1] + along[1] * distance + outward[1] * offset];
}

function edgeTransform(ctx: CanvasRenderingContext2D, state: SceneState, { start, along, outward }: EdgeRun) {
    const [x, y] = projectTile(state, ...start);
    ctx.transform((along[0] - along[1]) * SX, (along[0] + along[1]) * SY,
        (outward[0] - outward[1]) * SX, (outward[0] + outward[1]) * SY, x, y);
}

/** Baked scrub beyond the walkable map. No paths, interactions, or collision out here. */
export function paintLandscapeFringe(ctx: CanvasRenderingContext2D, state: SceneState, grass: string, layers: TerrainLayer[]) {
    const random = farmArtRandom(2749 + state.zone * 137);
    const { size, origin } = districts[state.zone]!;
    const [originX, originY] = projectTile(state, 0, 0);
    ctx.save();
    const transform = ctx.getTransform();
    ctx.transform(SX, SY, -SX, SY, originX, originY);
    // Mask all playable ground, not only this chunk's tiles, so a warmed neighbor cannot overpaint a seam.
    ctx.beginPath();
    ctx.rect(-5, -5, size + 10, size + 10);
    for (const { origin: [x, z], size: width } of districts) ctx.rect(x - origin[0], z - origin[1], width, width);
    ctx.clip("evenodd");
    ctx.setTransform(transform);
    for (const run of districtEdges(state.zone)) {
        if (run.shared) continue;
        const [x, y] = projectTile(state, ...run.start);
        ctx.save();
        edgeTransform(ctx, state, run);
        const haze = ctx.createLinearGradient(0, 0, 0, 1.80);
        haze.addColorStop(0, grass);
        haze.addColorStop(.46, "#7d977a93");
        haze.addColorStop(1, "#8da89000");
        ctx.beginPath();
        ctx.moveTo(0, -.06);
        ctx.lineTo(run.length, -.06);
        for (let i = run.length; i >= 0; i -= .5) {
            const reach = Math.min(1.68, .4 + Math.min(i, run.length - i) * .71);
            ctx.lineTo(i, reach * (.88 + Math.sin(i * 3.65 + x + y) * .12));
        }
        ctx.closePath();
        ctx.fillStyle = haze;
        ctx.fill();
        ctx.restore();

        for (let i = 1; i < run.length - .45; i += .48 + random() * .71) {
            const gap = .32 + random() * .77;
            const [px, py] = projectTile(state, ...pointOnEdge(run, i, gap));
            const size = 6 + random() * 8;
            const tint = ["#708d738a", "#7d95798f", "#879c7da2"][Math.floor(random() * 3)]!;
            ellipse(ctx, px + 3, py + 2, size * 1.05, size * .34, "#67866b4d", .17);
            ellipse(ctx, px - size * .31, py - size * .44, size * .69, size * .57, tint, -.36);
            ellipse(ctx, px + size * .42, py - size * .59, size * .65, size * .78, tint, .39);
            ellipse(ctx, px - size * .11, py - size * .85, size * .49, size * .81, tint, -.17);
        }
        // Stay away from the corners, where the next side's verge approaches.
        for (let i = 2.5 + random() * 2; i < run.length - 2.5; i += 3.4 + random() * 2.3) {
            const kind = random() < .66 ? "bramble" : "willow";
            addPlant(state, ctx, layers, pointOnEdge(run, i, .53 + random() * .47),
                (kind === "bramble" ? 13 : 24) + random() * 7, kind, Math.floor(i));
        }
    }
    ctx.restore();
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