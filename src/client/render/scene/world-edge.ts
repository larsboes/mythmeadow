import { districts } from "../../../domain/valley-map";
import type { RasterContext } from "../sprite-pixels";
import { farmArtRandom } from "./farm-scatter";
import { districtEdges, pointOnEdge, type EdgeRun } from "./landscape-verge";
import { edgeGradient, projectTile, shape, SX, SY, TERRAIN_HEIGHT, TERRAIN_PAD, WIDTH, type Point, type Projector } from "./projection";

/**
 * The end of the playable valley. Every district is an island in a sea of cloud: exposed edges
 * fade into cloud banks, edges facing the camera show the island's earthen underside, and water
 * that reaches an edge runs on as open sea into the mist. Nothing here is walkable.
 */

const CLOUD = "#eef3ee";
const CLOUD_SHADE = "#c9d6d2";
const UNDERSIDE = ["#6d5b45", "#4e4436"] as const;

/** A soft heap of cloud built from overlapping radial puffs. */
function paintCloudPuff(ctx: RasterContext | undefined, x: number, y: number, size: number, random: () => number) {
    const puff = (px: number, py: number, r: number, color: string, alpha: number) => {
        if (!ctx) return;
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

function edgePoint(state: Projector, run: EdgeRun, distance: number, offset = 0): Point {
    return projectTile(state, ...pointOnEdge(run, distance, offset));
}

/** Split an edge into contiguous stretches of water and of land, in edge-tile units. */
function stretches(state: Projector, run: EdgeRun) {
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

function fitsRaster(x: number, y: number, margin: number) {
    return x - margin > -TERRAIN_PAD && x + margin < WIDTH + TERRAIN_PAD &&
        y - margin > 0 && y + margin < TERRAIN_HEIGHT;
}

function edgeFade(ctx: RasterContext, state: Projector, run: EdgeRun, at: number, reach: number) {
    return edgeGradient(ctx, edgePoint(state, run, at), edgePoint(state, run, at + 1), edgePoint(state, run, at, reach));
}

/** Water keeps going beyond the last playable tile, losing contrast as it meets the cloud sea. */
function paintOpenSea(ctx: RasterContext, state: Projector, run: EdgeRun, water: readonly string[]) {
    for (const { from, to } of stretches(state, run).filter((part) => part.water)) {
        let reach = 3.6;
        const at = (end: number, sign: number) => edgePoint(state, run, end + sign * reach * .55, reach);
        // Finish the fade before a baked raster boundary can turn it into a straight, hard cutoff.
        while (reach > .35 && ![at(from, -1), at(to, 1)].every(([x, y]) => fitsRaster(x, y, 0))) reach *= .75;
        const gradient = edgeFade(ctx, state, run, (from + to) / 2, reach);
        gradient.addColorStop(0, water[0]!);
        gradient.addColorStop(.22, water[0] + "d0");
        gradient.addColorStop(.68, water[2] + "43");
        gradient.addColorStop(1, water[2] + "00");
        ctx.beginPath();
        ctx.moveTo(...edgePoint(state, run, from, -.065));
        ctx.lineTo(...edgePoint(state, run, to, -.065));
        ctx.lineTo(...edgePoint(state, run, to));
        ctx.quadraticCurveTo(...edgePoint(state, run, to + reach * .35, reach * .25), ...at(to, 1));
        ctx.lineTo(...at(from, -1));
        ctx.quadraticCurveTo(...edgePoint(state, run, from - reach * .35, reach * .25), ...edgePoint(state, run, from));
        ctx.fillStyle = gradient;
        ctx.fill();
    }
}

/** The island's earthen underside below land on an edge the camera can see, dissolving into cloud. */
function paintUnderside(ctx: RasterContext | undefined, state: Projector, run: EdgeRun, random: () => number) {
    for (const { from, to } of stretches(state, run).filter((part) => !part.water)) {
        const top: Point[] = [], bottom: Point[] = [];
        for (let i = from; i <= to; i++) {
            const [x, y] = edgePoint(state, run, i);
            const taper = Math.min(1, (i - from) * .7 + .2, (to - i) * .7 + .2);
            top.push([x, y]);
            bottom.push([x, y + taper * (46 + Math.sin(i * 1.7 + run.start[0]) * 12 + random() * 10)]);
        }
        if (ctx) {
            const y0 = Math.min(...top.map(([, y]) => y));
            const gradient = ctx.createLinearGradient(0, y0, 0, y0 + 90);
            gradient.addColorStop(0, UNDERSIDE[0]);
            gradient.addColorStop(.45, UNDERSIDE[1] + "d0");
            gradient.addColorStop(1, UNDERSIDE[1] + "00");
            shape(ctx, [...top, ...bottom.reverse()], gradient);
        }
        // Roots and strata hint at depth without drawing attention.
        for (let i = from + .4; i < to; i += .7 + random() * .6) {
            const [x, y] = edgePoint(state, run, i);
            const bend = x + (random() - .5) * 6, endX = x + (random() - .5) * 4, endY = y + 20 + random() * 14;
            if (!ctx) continue;
            ctx.beginPath();
            ctx.moveTo(x, y + 4);
            ctx.quadraticCurveTo(bend, y + 14, endX, endY);
            ctx.strokeStyle = "#3b33295a";
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }
    }
}

const exposedEdges = (state: Projector) => districtEdges(state.zone).filter(({ shared, gap }) => !shared && !gap);

export function maskGround(ctx: RasterContext, state: Projector, inset: number) {
    const { size, origin } = districts[state.zone]!;
    const [originX, originY] = projectTile(state, 0, 0);
    const transform = ctx.getTransform();
    ctx.transform(SX, SY, -SX, SY, originX, originY);
    ctx.beginPath();
    ctx.rect(-12, -12, size + 24, size + 24);
    for (const [zone, { origin: [x, z], size: width }] of districts.entries()) {
        const lip = zone === state.zone ? inset : 0;
        ctx.rect(x - origin[0] + lip, z - origin[1] + lip, width - 2 * lip, width - 2 * lip);
    }
    ctx.clip("evenodd");
    ctx.setTransform(transform);
}

function paintEdgeHaze(ctx: RasterContext, state: Projector, run: EdgeRun) {
    const haze = edgeFade(ctx, state, run, run.length / 2, 4.2);
    haze.addColorStop(0, CLOUD + "00");
    haze.addColorStop(.48, CLOUD + "8a");
    haze.addColorStop(.76, CLOUD + "5a");
    haze.addColorStop(1, CLOUD + "00");
    const hazeCorners = [edgePoint(state, run, 0, .15), edgePoint(state, run, run.length, .15),
        edgePoint(state, run, run.length + 1, 4.2), edgePoint(state, run, -1, 4.2)];
    if (hazeCorners.every(([x, y]) => fitsRaster(x, y, 0))) shape(ctx, hazeCorners, haze);
}

// Replay the fringe's seeded layout without rasterizing it to keep the foreground wisps in their
// original positions when the ground comes from a worker bitmap.
function traceFringe(state: Projector, runs: EdgeRun[], ctx?: RasterContext) {
    const random = farmArtRandom(5813 + state.zone * 211);
    for (const run of runs) if (facesCamera(run)) paintUnderside(ctx, state, run, random);
    for (const run of runs) {
        // Puffs cut by the baked canvas bounds would show a hard seam against the backdrop.
        if (ctx) paintEdgeHaze(ctx, state, run);
        for (let i = -.5; i < run.length + .5; i += .9 + random() * .8) {
            const [x, y] = edgePoint(state, run, i, 1.1 + random() * 1.8);
            const r = 22 + random() * 20;
            if (fitsRaster(x, y, r * 1.3)) paintCloudPuff(ctx, x, y, r, random);
        }
    }
    return random;
}

/** Bake static sea, haze, and earthen undersides at sea level. */
export function paintWorldEdge(ctx: RasterContext, state: Projector, water: readonly string[]) {
    if (state.groundLift) return;
    const runs = exposedEdges(state);
    ctx.save();
    maskGround(ctx, state, .065); // Overlap the shoreline's antialiased fill edge, not the adjacent district.
    for (const run of runs) paintOpenSea(ctx, state, run, water);
    ctx.restore();
    ctx.save();
    maskGround(ctx, state, 0);
    traceFringe(state, runs, ctx);
    ctx.restore();
}

/** Low cloud wisps that sort with scenery in front of the sea-level banks. */
export function* edgeClouds(state: Projector) {
    if (state.groundLift) return;
    const runs = exposedEdges(state);
    const random = traceFringe(state, runs);
    for (const run of runs) {
        if (!facesCamera(run)) continue;
        for (let i = 1.5; i < run.length - 1; i += 3.5 + random() * 3) {
            const offset = .55 + random() * .5, size = 16 + random() * 10, seed = random() * 1e6;
            yield {
                tile: pointOnEdge(run, i, offset),
                paint: (ctx: RasterContext, x: number, y: number) => paintCloudPuff(ctx, x, y, size, farmArtRandom(seed)),
            };
        }
    }
}
