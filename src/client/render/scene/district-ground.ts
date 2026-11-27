import { districtTile, worldTile } from "../../../domain/valley-map";
import type { DistrictTheme } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { paintMeadowSeams } from "./landscape-verge";
import { clipToTileSpace, paintMeadowBase, paintWash, strokeTrack } from "./ground-brush";
import { ellipse, projectTile, shape, SY, type SceneState } from "./projection";
import { paintShoreline } from "./shoreline";
import { paintTrackSeams } from "./track-seams";
import { paintSand } from "./beach";

const adjacent = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const inBounds = (size: number, x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size;

function* paintMeadow(ctx: CanvasRenderingContext2D, state: SceneState, theme: DistrictTheme) {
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
    ctx.restore();
    paintMeadowSeams(ctx, state, grass[1]);
    yield;

    const random = farmArtRandom(theme.seed);
    const grains = [grass[0] + "72", "#ddd39b49", grass[2] + "a2", "#3e64534a", "#b5b67a78"];
    for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
            if (theme.water(x, z)) continue;
            for (let i = 0; i < 4; i++) {
                const [px, py] = projectTile(state, x + .06 + random() * .88, z + .06 + random() * .88);
                ellipse(ctx, px, py, .58 + random() * 2.4, .36 + random() * .73, grains[i]!, random() - .50);
            }
        }
        if (z % 3 === 2) yield;
    }
}

function paintTracks(ctx: CanvasRenderingContext2D, state: SceneState, theme: DistrictTheme) {
    const { size, track, path, water, bridge } = theme;
    const hasTrack = (x: number, z: number) => path(x, z) && (!water(x, z) || bridge(x, z));
    const random = farmArtRandom(theme.seed ^ 409);
    ctx.save();
    clipToTileSpace(ctx, state, size);
    ctx.beginPath();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!hasTrack(x, z)) continue;
        const shiftX = Math.sin(z * 1.6) * .085, shiftZ = Math.sin(x * 1.8) * .070;
        for (const [dx, dz] of adjacent) {
            const nx = x + dx, nz = z + dz;
            // Round off dead ends; only carry paint to the edge where the world continues.
            if (inBounds(size, nx, nz) ? !hasTrack(nx, nz) : !districtTile(...worldTile(state.zone, nx, nz))) continue;
            ctx.moveTo(x + .5 + shiftX, z + .5 + shiftZ);
            ctx.quadraticCurveTo(x + .5 + dx * .25 + shiftX, z + .5 + dz * .25 + shiftZ,
                x + .5 + dx * .50, z + .5 + dz * .50);
        }
    }
    strokeTrack(ctx, [[.99, track[0]], [.83, track[1]], [.63, track[2]], [.36, track[3] + "4d"]]);
    paintTrackSeams(ctx, state.zone);
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!hasTrack(x, z) || bridge(x, z)) continue;
        const alongZ = hasTrack(x, z - 1) || hasTrack(x, z + 1);
        for (let i = 0; i < 7; i++) {
            const scatter = (random() - .5) * .53, along = random() * .94 - .47;
            const px = x + .5 + (alongZ ? scatter : along);
            const pz = z + .5 + (alongZ ? along : scatter);
            if (theme.paving && i % 2 === 0 && z > 1) {
                const width = .04 + random() * .105, height = width * .67;
                shape(ctx, [[px - width, pz - height * .4], [px - width * .74, pz - height],
                    [px + width * .5, pz - height * .82], [px + width, pz + height * .25],
                    [px + width * .68, pz + height], [px - width * .58, pz + height]],
                i % 3 ? track[1] + "85" : track[3] + "a2");
            } else ellipse(ctx, px, pz, .012 + random() * .037, .014 + random() * .020, i % 3 ? track[1] + "88" : track[3]);
        }
    }
    ctx.restore();
}

type Axis = "x" | "z";

/** Paint one plank run. `u` runs along the deck, `v` across it; the axis maps them to tile x and z. */
function paintDeckRun(ctx: CanvasRenderingContext2D, state: SceneState, theme: DistrictTheme,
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

function paintDecks(ctx: CanvasRenderingContext2D, state: SceneState, theme: DistrictTheme) {
    const { size, bridge } = theme;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!bridge(x, z)) continue;
        const alongZ = deckAxis(theme, x, z) === "z";
        if (alongZ ? bridge(x, z - 1) : bridge(x - 1, z)) continue;
        paintDeckRun(ctx, state, theme, alongZ ? "z" : "x", alongZ ? x : z, alongZ ? z : x);
    }
}

/** Bake continuous ground, shoreline and routes into the existing terrain chunk. */
export function* paintDistrictGround(ctx: CanvasRenderingContext2D, state: SceneState, theme: DistrictTheme) {
    yield* paintMeadow(ctx, state, theme);
    ctx.save();
    paintMeadowBase(ctx, state, theme.size, "#0000");
    ctx.clip();
    try {
        paintSand(ctx, state, theme);
        paintTracks(ctx, state, theme);
        yield;
        yield* paintShoreline(ctx, state, theme);
        paintDecks(ctx, state, theme);
    } finally { ctx.restore(); }
}
