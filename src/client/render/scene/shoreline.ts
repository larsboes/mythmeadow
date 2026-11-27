import type { Tile } from "../../../domain/map";
import type { DistrictTheme } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, projectTile, shape, type Point, type SceneState } from "./projection";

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

function softenedPath(ctx: CanvasRenderingContext2D, state: SceneState, loops: Edge[][]) {
    const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    ctx.beginPath();
    for (const loop of loops) {
        const vertices = loop.map(({ from }) => projectTile(state, ...from));
        ctx.moveTo(...mix(vertices.at(-1)!, vertices[0]!, .8));
        for (let i = 0; i < loop.length; i++) {
            const a = vertices[i]!, b = vertices[(i + 1) % loop.length]!;
            ctx.quadraticCurveTo(...a, ...mix(a, b, .22));
            const { from: [x, z], direction, outer } = loop[i]!;
            const [dx, dz] = sides[direction]!;
            const jitter = outer ? 0 : .018 + Math.sin(x * 9.62 + z * 8.1) * .082;
            ctx.lineTo(...projectTile(state, x + (loop[i]!.to[0] - x) * .54 + dx * jitter,
                z + (loop[i]!.to[1] - z) * .54 + dz * jitter));
            ctx.lineTo(...mix(a, b, .8));
        }
        ctx.closePath();
    }
}

/** Paint pools and their ripples into the terrain image; no water work is added to the draw loop. */
export function* paintShoreline(ctx: CanvasRenderingContext2D, state: SceneState, theme: DistrictTheme) {
    const { size, bank, waterColors, water } = theme;
    const loops = shoreline(size, water);
    const [gx, gy] = projectTile(state, size * .3, size * .26);
    const [hx, hy] = projectTile(state, size * .67, size * .65);
    const gradient = ctx.createLinearGradient(gx + 82, gy, hx - 142, hy + 80);
    gradient.addColorStop(0, waterColors[2]);
    gradient.addColorStop(.46, waterColors[1]);
    gradient.addColorStop(1, waterColors[0]);
    ctx.save();
    softenedPath(ctx, state, loops);
    ctx.lineJoin = "round";
    for (const [width, color] of [[13, bank[0]], [8, bank[1]], [3.2, bank[2]]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    ctx.fillStyle = gradient;
    ctx.fill("evenodd");
    ctx.clip("evenodd");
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
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!water(x, z) || theme.bridge(x, z)) continue;
        for (let i = 0; i < 11; i++) {
            const [px, py] = projectTile(state, x + random(), z + random());
            const rx = 2 + random() * 7;
            ellipse(ctx, px, py, rx, .35 + random() * .65, i % 3 ? bank[3] + "6e" : waterColors[0] + "64", -.18);
            if (i === 2) ellipse(ctx, px + 2, py + 1.8, rx * .62, .45, "#e5ead56a", -.18);
        }
    }
    ctx.restore();
    yield;
    for (const loop of loops) for (const { from: [x, z], to, direction, outer } of loop) {
        const [dx, dz] = sides[direction]!;
        const t = .22 + random() * .56;
        const wx = x + (to[0] - x) * t + dx * .12;
        const wz = z + (to[1] - z) * t + dz * .12;
        const tx = Math.floor(wx), tz = Math.floor(wz);
        if (outer || theme.bridge(tx, tz) || theme.path(tx, tz)) continue;
        const [px, py] = projectTile(state, wx, wz);
        const r = 1.4 + random() * 3.5;
        ellipse(ctx, px + 1, py + 1, r + 1.5, r * .45, "#354a3f67", .25);
        shape(ctx, [[px - r, py], [px - r * .7, py - r * .62], [px + r * .18, py - r * .83],
            [px + r, py - r * .2], [px + r * .55, py + r * .28]], random() > .42 ? bank[2] : "#8d8b74");
    }
}