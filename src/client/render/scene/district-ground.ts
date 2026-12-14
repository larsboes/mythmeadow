import type { RasterContext } from "../sprite-pixels";
import { buildRoadNetwork } from "../../../domain/terrain/road-spline";
import { districts, neighborTile } from "../../../domain/valley-map";
import type { DistrictTheme } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { paintMeadowSeams } from "./landscape-verge";
import { createMarkBatch } from "./mark-batch";
import { clipToTileSpace, paintGrassGrain, paintMeadowBase, paintWash, strokeTrack } from "./ground-brush";
import { ellipse, projectTile, shape, SY, type Projector } from "./projection";
import { paintShoreline } from "./shoreline";
import { paintTrackSeams } from "./track-seams";
import { paintSand } from "./beach";

const inBounds = (size: number, x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size;

function* paintMeadow(ctx: RasterContext, state: Projector, theme: DistrictTheme) {
    const { size, grass } = theme;
    const [x, y] = projectTile(state, 0, 0);
    const gradient = ctx.createLinearGradient(x - 230, y, x + 170, y + size * SY * 2);
    gradient.addColorStop(0, grass[0]);
    gradient.addColorStop(.42, grass[1]);
    gradient.addColorStop(1, grass[2]);
    paintMeadowBase(ctx, state, size, gradient);
    ctx.save();
    ctx.clip();
    for (const [tx, tz, radius, color] of theme.washes) {
        const [px, py] = projectTile(state, tx, tz);
        paintWash(ctx, px, py, radius, color, "a6");
    }
    const grains = [grass[0] + "72", "#ddd39b49", grass[2] + "a2", "#3e64534a", "#b5b67a78"];
    paintGrassGrain(ctx, grains, theme.seed, x - size * 36, y - 40, size * 72, size * SY * 2 + 80);
    ctx.restore();
    paintMeadowSeams(ctx, state, grass[1]);
    yield;
}

function paintTracks(ctx: RasterContext, state: Projector, theme: DistrictTheme) {
    const { size, track, path, water, bridge } = theme;
    const [originX, originZ] = districts[state.zone]!.origin;
    // Stop dirt tracks at bridge banks so dirt never bleeds wider than wooden planks over water.
    const hasTrack = (x: number, z: number) => path(x, z) && !water(x, z);
    const hasNeighborTrack = (x: number, z: number, dx: number, dz: number) => {
        const nx = x + dx, nz = z + dz;
        if (inBounds(size, nx, nz)) return path(nx, nz) && (!water(nx, nz) || bridge(nx, nz));
        const pos = neighborTile({ zone: state.zone, x, z }, dx, dz);
        return pos ? Boolean(districts[pos.zone]?.isPath(pos.x, pos.z)) : false;
    };
    const net = buildRoadNetwork(size, originX, originZ, hasTrack, hasNeighborTrack);
    const random = farmArtRandom(theme.seed ^ 409);
    ctx.save();
    clipToTileSpace(ctx, state, size);
    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const polyline of net.polylines) {
        ctx.moveTo(polyline[0]![0], polyline[0]![1]);
        for (let i = 1; i < polyline.length; i++) {
            ctx.lineTo(polyline[i]![0], polyline[i]![1]);
        }
    }
    for (const [dx, dz] of net.dots) {
        ctx.moveTo(dx - .02, dz);
        ctx.lineTo(dx + .02, dz);
    }
    strokeTrack(ctx, [[1.02, track[0]], [.84, track[1]], [.64, track[2]], [.36, track[3] + "52"]]);
    paintTrackSeams(ctx, state.zone);
    // Gravel stays under the tile-space transform and clip, so flush before restore.
    const marks = createMarkBatch(ctx);
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!hasTrack(x, z) || bridge(x, z)) continue;
        const alongZ = hasTrack(x, z - 1) || hasTrack(x, z + 1);
        for (let i = 0; i < 7; i++) {
            const scatter = (random() - .5) * .53, along = random() * .94 - .47;
            const px = x + .5 + (alongZ ? scatter : along);
            const pz = z + .5 + (alongZ ? along : scatter);
            if (theme.paving && i % 2 === 0 && z > 1) {
                const width = .04 + random() * .105, height = width * .67;
                marks.shape([[px - width, pz - height * .4], [px - width * .74, pz - height],
                    [px + width * .5, pz - height * .82], [px + width, pz + height * .25],
                    [px + width * .68, pz + height], [px - width * .58, pz + height]],
                i % 3 ? track[1] + "85" : track[3] + "a2");
            } else marks.ellipse(px, pz, .012 + random() * .037, .014 + random() * .020, i % 3 ? track[1] + "88" : track[3]);
        }
    }
    marks.flush();
    ctx.restore();
}

type Axis = "x" | "z";

/** Paint one plank run. `u` runs along the deck, `v` across it; the axis maps them to tile x and z. */
function paintDeckRun(ctx: RasterContext, state: Projector, theme: DistrictTheme,
    axis: Axis, lane: number, from: number) {
    const at = (u: number, v: number): [number, number] => axis === "x" ? [u, lane + v] : [lane + v, u];
    const bridge = (u: number) => theme.bridge(...at(u, 0).map(Math.floor) as [number, number]);
    const water = (u: number) => theme.water(...at(u, 0).map(Math.floor) as [number, number]);
    const path = (u: number) => theme.path(...at(u, 0).map(Math.floor) as [number, number]);
    const deck = (u: number, v: number, h = 0) => projectTile(state, ...at(u, v), h);
    const plank = (u: number, v: number, length: number, width: number, h: number, color: string) =>
        shape(ctx, [deck(u, v, h), deck(u + length, v, h), deck(u + length, v + width, h), deck(u, v + width, h)], color);
    // The road opens onto the boardwalk rather than turning into one.
    const singleWaterSpan = water(from) && !water(from - 1) && !water(from + 1);
    const start = !water(from) && path(from) && water(from + 1) ? from + .62 : singleWaterSpan ? from - .08 : from + .05;
    let end = from + 1;
    while (end < theme.size && bridge(end)) end++;
    end += singleWaterSpan ? .08 : -.13;
    // Fill the strip sometimes covered by the shoreline stroke, including the sand under the first boards.
    for (const [lip, sign] of [[start, -1], [end, 1]] as const) {
        const [bank, trail] = [lip + sign * .14, lip + sign * .55];
        shape(ctx, [deck(lip - sign * .13, .11), deck(bank, .08), deck(trail, .24),
            deck(trail, .76), deck(bank, .92), deck(lip - sign * .13, .83)], theme.track[1]);
        shape(ctx, [deck(lip - sign * .10, .18), deck(bank, .16), deck(trail, .28),
            deck(trail, .72), deck(bank, .84), deck(lip - sign * .10, .79)], theme.track[2]);
        for (const i of [0, 1, 2, 3]) {
            const [px, py] = deck(lip + sign * (.19 + i * .06), .27 + (i * .19) % .48);
            ellipse(ctx, px, py, 1.1 + (i % 2) * .55, .66, theme.track[3], .22);
        }
    }
    plank(start, .11, end - start, .79, -3, "#26383a96");
    plank(start, .10, end - start, .72, 1, "#5c4534");
    // Stone bank abutments on short water-crossing bridges
    if (singleWaterSpan) {
        plank(start - .10, .10, .14, .78, 1.2, "#8a8577");
        plank(end - .04, .10, .14, .78, 1.2, "#8a8577");
    }
    const count = Math.ceil((end - start) * 7);
    const step = (end - start) / count;
    for (let i = 0; i < count; i++) {
        const arch = singleWaterSpan ? Math.sin(((i + .5) / count) * Math.PI) * 1.8 : 0;
        plank(start + i * step, .13, step - .023, .66, 2 + arch, ["#bc9467", "#a57e58", "#c6a174", "#b38a61"][i % 4]!);
        if (i % 2 === 0) for (const border of [.18, .74]) {
            const [px, py] = deck(start + (i + .44) * step, border, 2.2 + arch);
            ellipse(ctx, px, py, .85, .66, "#684e3b");
        }
    }
    plank(start, .09, end - start, .048, 3, "#d4ac77");
    plank(start, .83, end - start, .052, 3, "#9f7651");
    if (singleWaterSpan) {
        for (const side of [.10, .84]) {
            const mid = (start + end) / 2;
            shape(ctx, [deck(start + .05, side, 10), deck(mid, side, 11.8), deck(end - .05, side, 10),
                deck(end - .05, side, 8.2), deck(mid, side, 10), deck(start + .05, side, 8.2)], side < .5 ? "#cca372" : "#9c754d");
            for (const u of [start + .05, mid, end - .05]) {
                const lift = u === mid ? 1.8 : 0;
                shape(ctx, [deck(u - .03, side, 1), deck(u + .03, side, 1),
                    deck(u + .03, side, 11.5 + lift), deck(u - .03, side, 11.5 + lift)], "#684b36");
            }
        }
    }
}

/** A single-tile bridge follows the banks' trails, not the channel underneath. */
export function deckAxis({ bridge, path }: Pick<DistrictTheme, "bridge" | "path">, x: number, z: number): Axis {
    const links = (rule: DistrictTheme["path"]) => [Number(rule(x - 1, z)) + Number(rule(x + 1, z)),
        Number(rule(x, z - 1)) + Number(rule(x, z + 1))] as const;
    const [decksX, decksZ] = links(bridge);
    if (decksX !== decksZ) return decksZ > decksX ? "z" : "x";
    const [roadsX, roadsZ] = links(path);
    return roadsZ > roadsX ? "z" : "x";
}

function paintDecks(ctx: RasterContext, state: Projector, theme: DistrictTheme) {
    const { size, bridge } = theme;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!bridge(x, z)) continue;
        const alongZ = deckAxis(theme, x, z) === "z";
        if (alongZ ? bridge(x, z - 1) : bridge(x - 1, z)) continue;
        paintDeckRun(ctx, state, theme, alongZ ? "z" : "x", alongZ ? x : z, alongZ ? z : x);
    }
}

/** Bake continuous ground, shoreline and routes into the existing terrain chunk. */
export function* paintDistrictGround(ctx: RasterContext, state: Projector, theme: DistrictTheme) {
    yield* paintMeadow(ctx, state, theme);
    ctx.save();
    paintMeadowBase(ctx, state, theme.size, "#0000");
    ctx.clip();
    try {
        paintSand(ctx, state, theme);
        paintTracks(ctx, state, theme);
        yield;
        yield* paintShoreline(ctx, state, theme);
        yield;
        paintDecks(ctx, state, theme);
    } finally { ctx.restore(); }
}
