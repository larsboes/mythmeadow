import { districts, worldTile } from "../../../domain/valley-map";
import { isEnclosedGap } from "../../../domain/world-gaps";
import type { RasterContext } from "../sprite-pixels";
import { farmArtRandom } from "./farm-scatter";
import { addPlant, type FoliageKind } from "./foliage";
import { districtEdges, pointOnEdge, type EdgeRun } from "./landscape-verge";
import { createMarkBatch } from "./mark-batch";
import { edgeGradient, projectTile, shape, type SceneState, type Projector } from "./projection";
import type { TerrainLayer } from "./scenery";
import { maskGround } from "./world-edge";

/**
 * An enclosed gap between districts is drawn as woodland that each bordering district grows into
 * from its own edge. Both sides meet on the same dark floor color at mid-gap, so the halves join
 * without a seam whichever district's raster is drawn last.
 */
const FLOOR = "#4d6845";
/** Each side paints this fraction of the gap's depth opaque, then fades out. */
const MEET = .6, FADE = .78;

const gapRuns = (zone: number) => districtEdges(zone).filter(({ gap }) => gap);

/** Count gap tiles straight out from the middle of a run. */
function gapDepth(zone: number, run: EdgeRun) {
    let depth = 0;
    while (depth < 32) {
        const [x, z] = pointOnEdge(run, run.length / 2, depth + .5).map(Math.floor) as [number, number];
        if (!isEnclosedGap(...worldTile(zone, x, z))) break;
        depth++;
    }
    return depth;
}

/** Paint the gap's floor from this district's edge toward the middle. */
export function paintGapFloor(ctx: RasterContext, state: Projector, grass: string) {
    const runs = gapRuns(state.zone);
    if (!runs.length) return;
    ctx.save();
    maskGround(ctx, state, 0);
    for (const run of runs) {
        const depth = gapDepth(state.zone, run);
        const at = (distance: number, offset: number) => projectTile(state, ...pointOnEdge(run, distance, offset));
        const gradient = edgeGradient(ctx, at(0, 0), at(1, 0), at(0, depth));
        gradient.addColorStop(0, grass);
        gradient.addColorStop(MEET * .7, FLOOR);
        gradient.addColorStop(MEET, FLOOR);
        gradient.addColorStop(FADE, FLOOR + "00");
        shape(ctx, [at(-.1, -.05), at(run.length + .1, -.05), at(run.length + .1, depth * FADE), at(-.1, depth * FADE)], gradient);
    }
    ctx.restore();
}

/** Plant trees from this district's edge into the gap, densest near the middle. */
export function addGapTrees(state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[], crowns: readonly FoliageKind[]) {
    const runs = gapRuns(state.zone);
    if (!runs.length) return;
    const shadows = createMarkBatch(ground);
    const random = farmArtRandom(7211 + state.zone * 53);
    let index = 0;
    for (const run of runs) {
        const reach = gapDepth(state.zone, run) * MEET;
        for (let along = .4; along < run.length; along += .75 + random() * .35) {
            for (let out = .35 + random() * .25; out < reach; out += .8 + random() * .3) {
                const tile = pointOnEdge(run, along + (random() - .5) * .3, out);
                addPlant(state, shadows, layers, tile, 30 + random() * 8, crowns[index % crowns.length]!, index++);
            }
        }
    }
    shadows.flush();
}

/** Districts that border an enclosed gap, for tests. */
export const gapBorderingDistricts = () => districts.flatMap((_, zone) => gapRuns(zone).length ? [zone] : []);
