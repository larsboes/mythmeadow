import type { RasterContext } from "../sprite-pixels";
import type { Tile } from "../../../domain/map";
import { districts, neighborTile } from "../../../domain/valley-map";
import { districtWaterDeep, type DistrictTheme } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { mixHex } from "./landscape-verge";
import { createMarkBatch } from "./mark-batch";
import { GROUND_BLEED } from "./ground-brush";
import { edgeGradient, projectTile, shape, type Point, type Projector } from "./projection";

type Edge = { from: Tile; to: Tile; outer: boolean; direction: number };
const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const corners = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

/** Walk only exposed cell edges, keeping water on the right; corner-touching pools stay separate. */
export function shoreline(size: number, isWater: (x: number, z: number) => boolean) {
    const edges = new Map<number, Edge[]>();
    const key = ([x, z]: Tile) => x + z * (size + 1);
    const inBounds = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!isWater(x, z)) continue;
        for (const [i, [dx, dz]] of sides.entries()) {
            const outer = !inBounds(x + dx, z + dz);
            if (!outer && isWater(x + dx, z + dz)) continue;
            const [ax, az] = corners[i]!;
            const [bx, bz] = corners[(i + 1) % 4]!;
            const from = [x + ax, z + az] as const;
            const index = key(from);
            if (!edges.has(index)) edges.set(index, []);
            edges.get(index)!.push({ from, to: [x + bx, z + bz], outer, direction: i });
        }
    }
    const loops: Edge[][] = [];
    while (edges.size) {
        let edge = edges.values().next().value![0]!;
        const start = key(edge.from), loop: Edge[] = [];
        for (;;) {
            const index = key(edge.from);
            const at = edges.get(index)!;
            at.splice(at.indexOf(edge), 1);
            if (!at.length) edges.delete(index);
            loop.push(edge);
            const next = key(edge.to);
            if (next === start) break;
            const candidates = edges.get(next)!;
            const forward = edge.direction;
            edge = [1, 0, 3, 2].map((turn) => candidates.find(({ direction }) => direction === (forward + turn) % 4)).find(Boolean)!;
        }
        loops.push(loop);
    }
    return loops;
}

function wetTile(edge: Edge): Tile {
    const [dx, dz] = sides[edge.direction]!;
    const [x, z] = edge.from, [tx, tz] = edge.to;
    return [Math.floor((x + tx - dx) / 2), Math.floor((z + tz - dz) / 2)];
}

/** The shared deep-water tone at an open mouth; absent where the fill edge is a real bank. */
export function openWaterColor(zone: number, edge: Edge) {
    if (!edge.outer) return;
    const [x, z] = wetTile(edge);
    const [dx, dz] = sides[edge.direction]!;
    const pos = neighborTile({ zone, x, z }, dx, dz);
    const local = districtWaterDeep(zone);
    if (!pos) return local;
    if (districts[pos.zone]!.terrain.is(pos.x, pos.z, "water")) return mixHex(local, districtWaterDeep(pos.zone));
}

function* openMouthRuns(loops: Edge[][], open: Map<Edge, string>) {
    for (const loop of loops) for (let i = 0; i < loop.length; i++) {
        const start = loop[i]!;
        const color = open.get(start);
        if (!color) continue;
        let end = start;
        let next = loop[i + 1];
        while (next && next.direction === start.direction && open.get(next) === color) {
            end = next;
            next = loop[++i + 1];
        }
        yield { start, end, color };
    }
}

function paintOpenMouths(ctx: RasterContext, state: Projector, loops: Edge[][], open: Map<Edge, string>, ocean: boolean) {
    for (const { start, end, color } of openMouthRuns(loops, open)) {
        const [dx, dz] = sides[start.direction]!;
        const at = ([x, z]: Tile, offset: number) => projectTile(state, x + dx * offset, z + dz * offset);
        const a = at(start.from, ocean ? .12 : 0), b = at(end.to, ocean ? .12 : 0);
        const inner = ocean ? -.12 : -1.4;
        const c = at(end.to, inner), d = at(start.from, inner);
        if (ocean) {
            // Overlap the antialiased edge under the fill, so two chunks meet without a hairline.
            shape(ctx, [a, b, c, d], color);
        } else {
            const gradient = edgeGradient(ctx, a, b, d);
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, color + "00");
            shape(ctx, [a, b, c, d], gradient);
        }
    }
}

function softenedPath(ctx: RasterContext, state: Projector, loops: Edge[][], open: Map<Edge, string>, banksOnly = false) {
    const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    ctx.beginPath();
    for (const loop of loops) {
        const firstOpen = loop.findIndex((edge) => open.has(edge));
        const start = (firstOpen + 1) % loop.length;
        for (let offset = 0; offset < loop.length; offset++) {
            const i = (start + offset) % loop.length;
            const edge = loop[i]!, prev = loop[(i + loop.length - 1) % loop.length]!;
            // Water that runs on into a neighbor overlaps it, like the ground beneath, so no grass shows at the seam.
            const [ox, oz] = open.has(edge) ? sides[edge.direction]!.map((step) => step * GROUND_BLEED) : [0, 0];
            const a = projectTile(state, edge.from[0] + ox!, edge.from[1] + oz!), b = projectTile(state, edge.to[0] + ox!, edge.to[1] + oz!);
            const incoming = open.has(prev) ? a : mix(projectTile(state, ...prev.from), a, .8);
            if (banksOnly && open.has(edge)) {
                if (!open.has(prev)) ctx.lineTo(...a);
                continue;
            }
            if (offset === 0 || (banksOnly && open.has(prev))) ctx.moveTo(...incoming);
            if (open.has(edge)) {
                ctx.lineTo(...a);
                ctx.lineTo(...b);
                continue;
            }
            ctx.quadraticCurveTo(...a, ...mix(a, b, .22));
            const { from: [x, z], direction, outer } = edge;
            const [dx, dz] = sides[direction]!;
            const jitter = outer ? 0 : .018 + Math.sin(x * 9.62 + z * 8.1) * .082;
            ctx.lineTo(...projectTile(state, x + (edge.to[0] - x) * .54 + dx * jitter,
                z + (edge.to[1] - z) * .54 + dz * jitter));
            ctx.lineTo(...mix(a, b, .8));
        }
        if (!banksOnly || firstOpen === -1) ctx.closePath();
    }
}

/** Paint pools and their ripples into the terrain image; no water work is added to the draw loop. */
export function* paintShoreline(ctx: RasterContext, state: Projector, theme: DistrictTheme) {
    const { size, bank, waterColors, water } = theme;
    const loops = shoreline(size, water);
    const open = new Map<Edge, string>();
    const mouthTiles = new Set<number>();
    for (const loop of loops) for (const edge of loop) {
        const color = openWaterColor(state.zone, edge);
        if (!color) continue;
        open.set(edge, color);
        const [x, z] = wetTile(edge);
        mouthTiles.add(z * size + x);
    }
    const [gx, gy] = projectTile(state, size * .3, size * .26);
    const [hx, hy] = projectTile(state, size * .67, size * .65);
    const gradient = ctx.createLinearGradient(gx + 82, gy, hx - 142, hy + 80);
    gradient.addColorStop(0, waterColors[2]);
    gradient.addColorStop(.46, waterColors[1]);
    gradient.addColorStop(1, waterColors[0]);
    ctx.save();
    softenedPath(ctx, state, loops, open, true);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const [width, color] of [[13, bank[0]], [8, bank[1]], [3.2, bank[2]]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    if (theme.ocean) paintOpenMouths(ctx, state, loops, open, true);
    softenedPath(ctx, state, loops, open);
    ctx.fillStyle = theme.ocean ? waterColors[0] : gradient;
    ctx.fill("evenodd");
    ctx.clip("evenodd");
    if (!theme.ocean) paintOpenMouths(ctx, state, loops, open, false);
    softenedPath(ctx, state, loops, open, true);
    ctx.strokeStyle = bank[3] + "93";
    ctx.lineWidth = 6;
    ctx.stroke();
    if (theme.sand) {
        // Surf: foam bands that follow the shoreline curve on the water side.
        for (const [width, color] of [[20, "#eef8f426"], [11, "#f2fbf73a"], [3.4, "#ffffffb0"]] as const) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.stroke();
        }
    }
    // Color from nearby trees falls across the channel. Clip the reflections to the same mask as the ripples.
    for (const [x, z, height] of theme.trees) {
        const tx = Math.floor(x), tz = Math.floor(z);
        const bankSide = sides.find(([dx, dz]) => tx + dx >= 0 && tx + dx < size && tz + dz >= 0 && tz + dz < size && water(tx + dx, tz + dz));
        if (!bankSide) continue;
        const [px, py] = projectTile(state, x + bankSide[0] * .65, z + bankSide[1] * .65);
        const reflection = ctx.createRadialGradient(px, py + 5, 2, px, py + 5, height * .65);
        reflection.addColorStop(0, theme.grass[2] + "82");
        reflection.addColorStop(1, theme.grass[2] + "00");
        ctx.fillStyle = reflection;
        ctx.fillRect(px - height, py - height, height * 2, height * 2);
    }
    const random = farmArtRandom(theme.seed ^ 42);
    // Ripples at an open mouth fade into the neighbor's water, so they fill at a lower opacity.
    const ripples = createMarkBatch(ctx), mouthRipples = createMarkBatch(ctx);
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!water(x, z) || theme.bridge(x, z)) continue;
        const marks = mouthTiles.has(z * size + x) ? mouthRipples : ripples;
        for (let i = 0; i < 11; i++) {
            const [px, py] = projectTile(state, x + random(), z + random());
            const rx = 2 + random() * 7;
            marks.ellipse(px, py, rx, .35 + random() * .65, i % 3 ? bank[3] + "6e" : waterColors[0] + "64", -.18);
            if (i === 2) marks.ellipse(px + 2, py + 1.8, rx * .62, .45, "#e5ead56a", -.18);
        }
    }
    ripples.flush();
    ctx.globalAlpha = .42;
    mouthRipples.flush();
    ctx.restore();
    yield;
    const stones = createMarkBatch(ctx);
    for (const loop of loops) for (const { from: [x, z], to, direction, outer } of loop) {
        const [dx, dz] = sides[direction]!;
        const t = .22 + random() * .56;
        const wx = x + (to[0] - x) * t + dx * .12;
        const wz = z + (to[1] - z) * t + dz * .12;
        const tx = Math.floor(wx), tz = Math.floor(wz);
        if (outer || theme.bridge(tx, tz) || theme.path(tx, tz)) continue;
        const [px, py] = projectTile(state, wx, wz);
        const r = 1.4 + random() * 3.5;
        stones.ellipse(px + 1, py + 1, r + 1.5, r * .45, "#354a3f67", .25);
        stones.shape([[px - r, py], [px - r * .7, py - r * .62], [px + r * .18, py - r * .83],
            [px + r, py - r * .2], [px + r * .55, py + r * .28]], random() > .42 ? bank[2] : "#8d8b74");
    }
    stones.flush();
}