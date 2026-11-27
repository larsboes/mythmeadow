import { FARM_SIZE, homeFarm, Zone } from "../../../domain/map";
import { buildRoadNetwork } from "../../../domain/terrain/road-spline";
import { districts, neighborTile } from "../../../domain/valley-map";
import { districtWaterDeep } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { clipToTileSpace, paintGrassGrain, paintMeadowBase, paintWash, strokeTrack } from "./ground-brush";
import { mixHex } from "./landscape-verge";
import { edgeGradient, ellipse, projectTile, shape, type Point, type SceneState } from "./projection";
import { paintTrackSeams } from "./track-seams";

const creekSteps = FARM_SIZE * 5;

/** Paints continuous grass and breaks up its color with meadow and shadow patches. */
export function* paintFarmMeadow(state: SceneState, context: CanvasRenderingContext2D) {
    const [backX, backY] = projectTile(state, 0, 0);
    const [, endY] = projectTile(state, FARM_SIZE, FARM_SIZE);
    const gradient = context.createLinearGradient(backX - 180, backY, backX + 180, endY);
    gradient.addColorStop(0, "#98ac6d");
    gradient.addColorStop(.38, "#849b63");
    gradient.addColorStop(.72, "#77935e");
    gradient.addColorStop(1, "#5e805a");
    context.save();
    paintMeadowBase(context, state, FARM_SIZE, gradient);
    context.clip();
    for (const [x, z, radius, color] of [
        [3.4, 2.7, 112, "#c8bd7c"], [6.8, 4.5, 92, "#b0ac66"], [7.8, 8, 130, "#426c5b"],
        [1.2, 7.2, 117, "#73934f"], [13.7, 8.3, 180, "#a0a569"], [4.2, 14.4, 180, "#4b765b"],
        [13.6, 14.7, 180, "#64856a"],
    ] as const) {
        const [px, py] = projectTile(state, x, z);
        paintWash(context, px, py, radius, color, "78");
    }
    const tints = ["#d2ca856e", "#b9b7728a", "#64834e6a", "#405d43a3", "#a5ba776e"];
    paintGrassGrain(context, tints, 7813, backX - FARM_SIZE * 36, backY - 40, FARM_SIZE * 72, endY - backY + 80);
    context.restore();
    yield;
}

/** Draws worn tracks over the farm's authored tile routes, connected seamlessly to every bordering region. */
export function paintFarmTracks(state: SceneState, context: CanvasRenderingContext2D) {
    const hasTrack = (x: number, z: number) => homeFarm.isPath(x, z) && (!homeFarm.isWater(x, z) || homeFarm.isBridge(x, z));
    const hasNeighborTrack = (x: number, z: number, dx: number, dz: number) => {
        const nx = x + dx, nz = z + dz;
        if (nx >= 0 && nz >= 0 && nx < FARM_SIZE && nz < FARM_SIZE) return hasTrack(nx, nz);
        const pos = neighborTile({ zone: Zone.Farm, x, z }, dx, dz);
        return pos ? Boolean(districts[pos.zone]?.isPath(pos.x, pos.z)) : false;
    };
    const net = buildRoadNetwork(FARM_SIZE, 0, 0, hasTrack, hasNeighborTrack);
    context.save();
    clipToTileSpace(context, state, FARM_SIZE);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    for (const polyline of net.polylines) {
        context.moveTo(polyline[0]![0], polyline[0]![1]);
        for (let i = 1; i < polyline.length; i++) context.lineTo(polyline[i]![0], polyline[i]![1]);
    }
    for (const [dx, dz] of net.dots) {
        context.moveTo(dx - .02, dz);
        context.lineTo(dx + .02, dz);
    }
    // Cottage doorstep spur
    context.moveTo(2.81, 3.02);
    context.bezierCurveTo(2.65, 3.56, 2.52, 4.05, 2.92, 4.43);
    strokeTrack(context, [[.99, "#98a36a80"], [.88, "#aba670"], [.74, "#b7a372"],
        [.62, "#c0ad7d"], [.44, "#c6b584b8"]]);
    paintTrackSeams(context, Zone.Farm);
    // Speckle the worn surface along its length while leaving the track edges legible.
    const random = farmArtRandom(409);
    for (let i = 0; i < 200; i++) {
        const alongTrack = i < 110;
        const t = random(), offset = (random() - .5) * .38;
        const px = alongTrack ? 3.48 + offset : .2 + t * 6.6;
        const pz = alongTrack ? 4.83 + t * (FARM_SIZE - 4.95) : 4.52 + offset;
        context.beginPath();
        context.ellipse(px, pz, .015 + random() * .038, .014 + random() * .036, t * 5, 0, Math.PI * 2);
        context.fillStyle = i % 3 ? "#8d78574e" : "#edda9e76";
        context.fill();
    }
    context.restore();
}

function creekBanks(z: number): readonly [number, number] {
    const branch = Math.max(0, Math.min(1, (z - 5.76) * 3.7, (11.2 - z) * 3.8));
    const bend = Math.sin(z * 2.15) * .07 + Math.sin(z * 5.51) * .035;
    return [8.06 - branch * .96 + bend, 8.95 + Math.sin(z * 1.75 + .9) * .09 - bend * .33];
}

const creekColumn = 8; // The creek's authored north and south outlet tile.

function creekEdge(state: SceneState, bank: 0 | 1, offset: number, height: number): Point[] {
    return Array.from({ length: creekSteps + 1 }, (_, index) => {
        const z = index / 5;
        const t = Math.min(1, z / 1.4, (FARM_SIZE - z) / 1.4);
        const along = t * t * (3 - 2 * t);
        const mouth = creekColumn + bank;
        return projectTile(state, mouth + (creekBanks(z)[bank] + offset - mouth) * along, z, height * along);
    });
}

function paintCreekMouths(state: SceneState, ctx: CanvasRenderingContext2D) {
    for (const dz of [-1, 1]) {
        const z = dz < 0 ? 0 : FARM_SIZE;
        const next = neighborTile({ zone: Zone.Farm, x: creekColumn, z: dz < 0 ? z : z - 1 }, 0, dz);
        if (!next || !districts[next.zone]!.terrain.is(next.x, next.z, "water")) continue;
        const a = projectTile(state, creekColumn, z), b = projectTile(state, creekColumn + 1, z);
        const inner = z - dz * 1.4;
        const c = projectTile(state, creekColumn + 1, inner), d = projectTile(state, creekColumn, inner);
        const color = mixHex(districtWaterDeep(Zone.Farm), districtWaterDeep(next.zone));
        const gradient = edgeGradient(ctx, a, b, d);
        gradient.addColorStop(0, color);
        gradient.addColorStop(1, color + "00");
        shape(ctx, [a, b, c, d], gradient);
    }
}

function strip(context: CanvasRenderingContext2D, a: Point[], b: Point[], color: string | CanvasGradient) {
    shape(context, [...a, ...b.toReversed()], color);
}

/** Paints the creek as one channel with sloped, uneven banks and a lower water surface. */
export function paintFarmCreek(state: SceneState, context: CanvasRenderingContext2D) {
    const near = creekEdge(state, 0, -.06, 0);
    const far = creekEdge(state, 1, .07, 0);
    const nearWater = creekEdge(state, 0, .14, -4);
    const farWater = creekEdge(state, 1, -.13, -4);
    strip(context, creekEdge(state, 0, -.18, 0), creekEdge(state, 1, .17, 0), "#71884f");
    strip(context, near, nearWater, "#8b7854");
    strip(context, farWater, far, "#b29b6b");
    strip(context, creekEdge(state, 0, -.035, -1), creekEdge(state, 0, .1, -4), "#655f4d");
    strip(context, creekEdge(state, 1, -.065, -3), creekEdge(state, 1, .025, -1), "#8c795b");
    const [wx, wy] = projectTile(state, 8.5, 4);
    const water = context.createLinearGradient(wx - 88, wy + 45, wx + 102, wy - 80);
    water.addColorStop(0, "#2e7379");
    water.addColorStop(.49, "#367f7b");
    water.addColorStop(1, "#6eaa98");
    strip(context, nearWater, farWater, water);
    context.save();
    context.clip();
    // Recess the current in the middle. Broken shallows will still read against the shaded bank at dusk.
    strip(context, nearWater, creekEdge(state, 0, .25, -4), "#244c526a");
    strip(context, creekEdge(state, 1, -.33, -4), farWater, "#a5c5a379");
    strip(context, creekEdge(state, 1, -.22, -4), farWater, "#c6d0a45e");
    for (const [z, depth, radius] of [[3.06, .43, 46], [4.73, .28, 37], [6.57, .32, 70], [7.73, .69, 43]] as const) {
        const [left, right] = creekBanks(z);
        const [x, y] = projectTile(state, left + (right - left) * depth, z, -4);
        paintWash(context, x, y, radius, z > 6 ? "#214c59" : "#2d5149", "ab");
        for (let band = 0; band < 5; band++) {
            const [px, py] = projectTile(state, left + (right - left) * (.70 + band * .036), z + band * .14, -4);
            const spread = (1 - Math.abs(band - 2) * .20) * 10;
            ellipse(context, px, py, spread, .65 + band * .19, band % 2 ? "#ced9b07c" : "#7cae9b9c", -.32);
            if (band === 2) ellipse(context, px + 1, py - 1, spread * .77, .50, "#e8e6bdac", -.32);
        }
    }
    const random = farmArtRandom(42);
    for (let i = 0; i < 120; i++) {
        const z = .1 + random() * (FARM_SIZE - .2);
        const [left, right] = creekBanks(z);
        const [x, y] = projectTile(state, left + .18 + (right - left - .36) * random(), z, -4);
        ellipse(context, x, y, 1.8 + random() * 7.2, .32 + random() * .62,
            i % 4 ? "#a7d0af60" : "#245f6e66", -.42);
    }
    paintCreekMouths(state, context);
    context.restore();
    for (let i = 0; i < 66; i++) {
        const z = .12 + random() * (FARM_SIZE - .24);
        const side = i % 2;
        const x = creekBanks(z)[side] + (side ? -.02 : .045);
        const [px, py] = projectTile(state, x, z, -1);
        ellipse(context, px, py, 1.6 + random() * 2.3, 1 + random() * .8, side ? "#d3be8d" : "#ad9d79", -.4);
    }
    for (const [bank, z, size] of [[0, 3.6, 6], [0, 4.7, 5], [1, 4.2, 8], [1, 5.38, 5], [0, 5.67, 7], [0, 6.84, 7]] as const) {
        const [x, y] = projectTile(state, creekBanks(z)[bank] + (bank ? .09 : -.12), z);
        ellipse(context, x + size * .3, y + 1, size, size * .44, "#42574992", .24);
        shape(context, [[x - size, y], [x - size * .61, y - size * .77], [x + size * .21, y - size],
            [x + size * .87, y - size * .56], [x + size * .95, y + 1], [x + size * .09, y + size * .36]], "#786f5e");
        shape(context, [[x - size, y], [x - size * .61, y - size * .77], [x + size * .21, y - size],
            [x + size * .87, y - size * .56], [x + size * .04, y - size * .27]], "#b3a280");
    }
    // Arched timber footbridge with stone bank abutments, deeper creek shadow, and low rail posts.
    const deck = (x: number, z: number, h = 0) => projectTile(state, x, z, h);
    // Water cast shadow underneath the bridge span
    shape(context, [deck(7.92, 2.22, -4), deck(9.08, 2.22, -4), deck(9.08, 2.98, -4), deck(7.92, 2.98, -4)], "#1c3a3e88");
    // Stone abutments anchoring each bank end
    for (const [ax0, ax1] of [[7.76, 7.94], [9.06, 9.24]] as const) {
        shape(context, [deck(ax0, 2.10, 1), deck(ax1, 2.10, 1), deck(ax1, 2.92, 1), deck(ax0, 2.92, 1)], "#8e8878");
        shape(context, [deck(ax0, 2.92, 1), deck(ax1, 2.92, 1), deck(ax1, 2.92, -3), deck(ax0, 2.92, -3)], "#5f5b50");
    }
    // Side beam & subtle arched planks
    shape(context, [deck(7.84, 2.16, 1), deck(9.16, 2.16, 1), deck(9.16, 2.86, 1), deck(7.84, 2.86, 1)], "#5c4534");
    for (let step = 0; step < 9; step++) {
        const x = 7.86 + step * .142;
        const arch = Math.sin(((step + .5) / 9) * Math.PI) * 2.2;
        const tone = ["#bc9467", "#a97e57", "#c49d70", "#9e7550"][step % 4]!;
        shape(context, [deck(x, 2.17, 2 + arch), deck(x + .126, 2.17, 2 + arch),
            deck(x + .126, 2.84, 2 + arch), deck(x, 2.84, 2 + arch)], tone);
    }
    // Low timber corner posts & handrails
    for (const z of [2.16, 2.84]) {
        shape(context, [deck(7.88, z, 10), deck(8.50, z, 12), deck(9.12, z, 10),
            deck(9.12, z, 8), deck(8.50, z, 10), deck(7.88, z, 8)], z < 2.5 ? "#c99f6d" : "#9c754d");
        for (const px of [7.88, 8.50, 9.12]) {
            const arch = px === 8.50 ? 2 : 0;
            shape(context, [deck(px - .035, z, 1), deck(px + .035, z, 1),
                deck(px + .035, z, 12 + arch), deck(px - .035, z, 12 + arch)], "#6b4d37");
        }
    }
}
