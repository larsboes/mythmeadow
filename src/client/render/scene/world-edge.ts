import { districts } from "../../../domain/valley-map";
import { farmArtRandom } from "./farm-scatter";
import { districtEdges, pointOnEdge, type EdgeRun } from "./landscape-verge";
import { projectTile, shape, SX, SY, TERRAIN_HEIGHT, TERRAIN_PAD, WIDTH, type Point, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

/**
 * The end of the playable valley. Every district is an island in a sea of cloud: exposed edges
 * fade into cloud banks, edges facing the camera show the island's earthen underside, and water
 * that reaches an edge runs on as open sea into the mist. Nothing here is walkable.
 */

const CLOUD = "#eef3ee";
const CLOUD_SHADE = "#c9d6d2";
const UNDERSIDE = ["#6d5b45", "#4e4436"] as const;

/** A soft heap of cloud built from overlapping radial puffs. */
function paintCloudPuff(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, random: () => number) {
    const puff = (px: number, py: number, r: number, color: string, alpha: number) => {
        const gradient = ctx.createRadialGradient(px, py - r * .2, r * .1, px, py, r);
        const hex = Math.round(alpha * 255).toString(16).padStart(2, "0");
        gradient.addColorStop(0, color + hex);
        gradient.addColorStop(.62, color + Math.round(alpha * 170).toString(16).padStart(2, "0"));
        gradient.addColorStop(1, color + "00");
        ctx.fillStyle = gradient;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
    };
    // Shade underneath, then three to five lit lobes on top.
    puff(x + size * .1, y + size * .28, size * 1.15, CLOUD_SHADE, .55);
    const lobes = 3 + Math.floor(random() * 3);
    for (let i = 0; i < lobes; i++) {
        const angle = (i / lobes) * Math.PI - Math.PI;
        puff(x + Math.cos(angle) * size * .62, y + Math.sin(angle) * size * .3, size * (.55 + random() * .3), CLOUD, .92);
    }
    puff(x, y - size * .12, size * .7, "#ffffff", .7);
}

const facesCamera = ({ outward: [x, z] }: EdgeRun) => x > 0 || z > 0;

function edgePoint(state: SceneState, run: EdgeRun, distance: number, offset = 0): Point {
    return projectTile(state, ...pointOnEdge(run, distance, offset));
}

/** Split an edge into contiguous stretches of water and of land, in edge-tile units. */
function stretches(state: SceneState, run: EdgeRun) {
    const region = districts[state.zone]!;
    const wet = (i: number) => {
        const [tx, tz] = pointOnEdge(run, i + .5, -.5).map(Math.floor) as [number, number];
        return region.terrain.is(tx, tz, "water");
    };
    const parts: { from: number; to: number; water: boolean }[] = [];
    for (let i = 0; i < run.length; i++) {
        const water = wet(i), last = parts[parts.length - 1];
        if (last && last.water === water) last.to = i + 1;
        else parts.push({ from: i, to: i + 1, water });
    }
    return parts;
}

/** Water that meets the edge keeps going as sea, fading into mist a few tiles out. */
function paintOpenSea(ctx: CanvasRenderingContext2D, state: SceneState, run: EdgeRun, water: readonly string[]) {
    for (const { from, to } of stretches(state, run).filter((part) => part.water)) {
        const middle = (from + to) / 2;
        const [ax, ay] = edgePoint(state, run, middle), [bx, by] = edgePoint(state, run, middle, 3.4);
        const gradient = ctx.createLinearGradient(ax, ay, bx, by);
        gradient.addColorStop(0, water[1]!);
        gradient.addColorStop(.5, water[2] + "b0");
        gradient.addColorStop(1, CLOUD + "00");
        shape(ctx, [edgePoint(state, run, from), edgePoint(state, run, to),
            edgePoint(state, run, to + 1.2, 3.4), edgePoint(state, run, from - 1.2, 3.4)], gradient);
    }
}

/** The island's earthen underside below land on an edge the camera can see, dissolving into cloud. */
function paintUnderside(ctx: CanvasRenderingContext2D, state: SceneState, run: EdgeRun, random: () => number) {
    for (const { from, to } of stretches(state, run).filter((part) => !part.water)) {
        const top: Point[] = [], bottom: Point[] = [];
        for (let i = from; i <= to; i++) {
            const [x, y] = edgePoint(state, run, i);
            const taper = Math.min(1, (i - from) * .7 + .2, (to - i) * .7 + .2);
            top.push([x, y]);
            bottom.push([x, y + taper * (46 + Math.sin(i * 1.7 + run.start[0]) * 12 + random() * 10)]);
        }
        const y0 = Math.min(...top.map(([, y]) => y));
        const gradient = ctx.createLinearGradient(0, y0, 0, y0 + 90);
        gradient.addColorStop(0, UNDERSIDE[0]);
        gradient.addColorStop(.45, UNDERSIDE[1] + "d0");
        gradient.addColorStop(1, UNDERSIDE[1] + "00");
        shape(ctx, [...top, ...bottom.reverse()], gradient);
        // Roots and strata hint at depth without drawing attention.
        for (let i = from + .4; i < to; i += .7 + random() * .6) {
            const [x, y] = edgePoint(state, run, i);
            ctx.beginPath();
            ctx.moveTo(x, y + 4);
            ctx.quadraticCurveTo(x + (random() - .5) * 6, y + 14, x + (random() - .5) * 4, y + 20 + random() * 14);
            ctx.strokeStyle = "#3b33295a";
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }
    }
}

/**
 * Paint the end of the world beyond a district's exposed edges and add cloud wisps in front of the
 * edges nearest the camera.
 */
export function paintWorldEdge(ctx: CanvasRenderingContext2D, state: SceneState, water: readonly string[], layers: TerrainLayer[]) {
    const random = farmArtRandom(5813 + state.zone * 211);
    const runs = districtEdges(state.zone).filter(({ shared }) => !shared);
    const { size, origin } = districts[state.zone]!;
    const [originX, originY] = projectTile(state, 0, 0);
    ctx.save();
    // Mask all playable ground, not only this district's, so this chunk never paints over a neighbor.
    const transform = ctx.getTransform();
    ctx.transform(SX, SY, -SX, SY, originX, originY);
    ctx.beginPath();
    ctx.rect(-12, -12, size + 24, size + 24);
    for (const { origin: [x, z], size: width } of districts) ctx.rect(x - origin[0], z - origin[1], width, width);
    ctx.clip("evenodd");
    ctx.setTransform(transform);
    // Puffs that would be cut by the baked canvas bounds would show a hard seam against the backdrop.
    const fits = (x: number, y: number, r: number) =>
        x - r > -TERRAIN_PAD && x + r < WIDTH + TERRAIN_PAD && y - r > 0 && y + r < TERRAIN_HEIGHT;
    for (const run of runs) paintOpenSea(ctx, state, run, water);
    for (const run of runs) if (facesCamera(run)) paintUnderside(ctx, state, run, random);
    for (const run of runs) {
        // A bright haze right at the edge, then heaped banks further out.
        const [ax, ay] = edgePoint(state, run, run.length / 2, .2);
        const [bx, by] = edgePoint(state, run, run.length / 2, 3.4);
        const haze = ctx.createLinearGradient(ax, ay, bx, by);
        haze.addColorStop(0, CLOUD + "00");
        haze.addColorStop(.3, CLOUD + "c8");
        haze.addColorStop(.7, CLOUD + "70");
        haze.addColorStop(1, CLOUD + "00");
        shape(ctx, [edgePoint(state, run, -1, .15), edgePoint(state, run, run.length + 1, .15),
            edgePoint(state, run, run.length + 3, 6), edgePoint(state, run, -3, 6)], haze);
        for (let i = -.5; i < run.length + .5; i += .9 + random() * .8) {
            const [x, y] = edgePoint(state, run, i, 1.1 + random() * 1.8);
            const r = 22 + random() * 20;
            if (fits(x, y, r * 1.3)) paintCloudPuff(ctx, x, y, r, random);
        }
    }
    ctx.restore();
    for (const run of runs) {
        if (!facesCamera(run)) continue;
        for (let i = 1.5; i < run.length - 1; i += 3.5 + random() * 3) {
            const offset = .55 + random() * .5, size = 16 + random() * 10, seed = random() * 1e6;
            addScenery(state, layers, pointOnEdge(run, i, offset), 50, 40, 50, 30, (sprite, x, y) =>
                paintCloudPuff(sprite, x, y, size, farmArtRandom(seed)));
        }
    }
}
