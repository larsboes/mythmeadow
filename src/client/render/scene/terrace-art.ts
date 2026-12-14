import type { RasterContext } from "../sprite-pixels";
import type { Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { districts } from "../../../domain/valley-map";
import { districtTrackMid } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, LEVEL_HEIGHT, projectTile, shape, type Point, type Projector } from "./projection";
import { createMarkBatch } from "./mark-batch";
import { faceDrops, levelAt, stairsAscent, tracePolygon } from "./terrace-geometry";

/** Terrace art: cliff faces, deck posts, stairs, snow, rims, and contact shadows. */

/** Cliff colors: the sunlit south face, the shaded east face, fissures, and the grass rim. */
export type Rock = {
    readonly lit: string; readonly shade: string; readonly seam: string; readonly lip: string;
    /** Terraces at or above this level are dusted with snow. */
    readonly snowline?: number;
};


function lerp([ax, ay]: Point, [bx, by]: Point, t: number): Point {
    return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

/** One cliff face: irregular rock slabs split by fissures, a ledge per level, and a rim matching the top ground. */
function paintFace(ctx: RasterContext, corners: [Point, Point, Point, Point],
    levels: number, rock: Rock, tone: string, seed: number, lipColor = rock.lip, mossy = true) {
    const [topA, topB, baseB, baseA] = corners;
    const random = farmArtRandom(seed);
    shape(ctx, corners, tone);
    // Slabs: vertical bands with jittered seams, each a little lighter or darker than the face.
    const cuts = [0];
    while (cuts[cuts.length - 1]! < .82) cuts.push(cuts[cuts.length - 1]! + .26 + random() * .3);
    cuts.push(1);
    for (let i = 0; i < cuts.length - 1; i++) {
        const [u0, u1] = [cuts[i]!, cuts[i + 1]!];
        const sway = (random() - .5) * .08;
        const slab: Point[] = [lerp(topA, topB, u0 + .015), lerp(topA, topB, u1 - .015),
            lerp(baseA, baseB, u1 - .015 + sway), lerp(baseA, baseB, u0 + .015 + sway)];
        shape(ctx, slab, random() < .5 ? rock.lit + "26" : rock.seam + "1f");
        if (i === 0) continue;
        // A fissure that wanders down the seam between two slabs.
        ctx.beginPath();
        ctx.moveTo(...lerp(topA, topB, u0));
        for (let t = .25; t <= 1.001; t += .25) {
            const [px, py] = lerp(lerp(topA, topB, u0), lerp(baseA, baseB, u0 + sway), t);
            ctx.lineTo(px + (random() - .5) * 2.2, py);
        }
        ctx.strokeStyle = rock.seam + "b0";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(...lerp(lerp(topA, topB, u0 + .02), lerp(baseA, baseB, u0 + .02 + sway), .15));
        ctx.lineTo(...lerp(lerp(topA, topB, u0 + .02), lerp(baseA, baseB, u0 + .02 + sway), .7));
        ctx.strokeStyle = "#f4ecd640";
        ctx.lineWidth = .8;
        ctx.stroke();
    }
    // A worn ledge marks each terrace level within a tall face.
    for (let level = 1; level < levels; level++) {
        const t = level / levels;
        ctx.beginPath();
        ctx.moveTo(...lerp(topA, baseA, t));
        for (let u = .2; u <= 1.001; u += .2) {
            const [px, py] = lerp(lerp(topA, baseA, t), lerp(topB, baseB, t), u);
            ctx.lineTo(px, py + (random() - .5) * 1.8);
        }
        ctx.strokeStyle = rock.seam + "99";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ellipse(ctx, ...lerp(lerp(topA, baseA, t), lerp(topB, baseB, t), .2 + random() * .6), 2.2, 1, rock.lip + "aa");
    }
    const foot = ctx.createLinearGradient(0, Math.min(topA[1], topB[1]), 0, Math.max(baseA[1], baseB[1]));
    foot.addColorStop(0, "#fff1d212");
    foot.addColorStop(.55, "#0000");
    foot.addColorStop(1, "#1d241c66");
    shape(ctx, corners, foot);
    // Rim along the top edge: grass overhangs with moss tufts, while paths/sand keep a clean verge.
    ctx.beginPath();
    ctx.moveTo(...topA);
    for (let i = 1; i <= 8; i++) {
        const [px, py] = lerp(topA, topB, i / 8);
        ctx.lineTo(px, py + (mossy ? 1.2 + random() * 2.6 : .9 + random() * 1.1));
    }
    ctx.lineTo(...topB);
    ctx.closePath();
    ctx.fillStyle = lipColor;
    ctx.fill();
    if (mossy) for (let i = 0; i < 2; i++) {
        if (random() < .45) continue;
        const [px, py] = lerp(topA, topB, .15 + random() * .7);
        ellipse(ctx, px, py + 4, 1.2, 2.6 + random() * 4, lipColor + "d0");
    }
}

function paintDeckPosts(ctx: RasterContext, [topA, topB, baseB, baseA]: [Point, Point, Point, Point]) {
    shape(ctx, [topA, topB, baseB, baseA], "#1f2a2238");
    for (const t of [.12, .88]) {
        const x = topA[0] + (topB[0] - topA[0]) * t, y = topA[1] + (topB[1] - topA[1]) * t;
        const bottom = baseA[1] + (baseB[1] - baseA[1]) * t;
        ctx.fillStyle = "#5d4532";
        ctx.fillRect(x - 1.6, y, 3.2, bottom - y);
        ctx.fillStyle = "#8a6646";
        ctx.fillRect(x - 1.6, y, 1.2, bottom - y);
    }
    ctx.beginPath();
    ctx.moveTo(topA[0], topA[1] + 3);
    ctx.lineTo(topB[0], topB[1] + 3);
    ctx.strokeStyle = "#6f5139";
    ctx.lineWidth = 2;
    ctx.stroke();
}

export function paintFaces(ctx: RasterContext, state: Projector, x: number, z: number, rock: Rock) {
    const { terrain } = districts[state.zone]!;
    const top = terrain.level(x, z);
    const [dropS, dropE] = faceDrops(state.zone, x, z);
    const kind = terrain.kind(x, z);
    const deck = terrain.is(x, z, "deck");
    const water = kind === Ground.Water;
    const pathLip = kind === Ground.Path || kind === Ground.Stairs;
    const sandLip = kind === Ground.Sand;
    const lipColor = pathLip ? districtTrackMid(state.zone) : sandLip ? "#d8caa2" : rock.lip;
    const mossy = !pathLip && !sandLip;
    const at = (px: number, pz: number, level: number) => projectTile(state, px, pz, level * LEVEL_HEIGHT);
    const seed = 0x5eed + x * 131 + z * 977 + state.zone * 7919;
    const face = (corners: [Point, Point, Point, Point], drop: number, tone: string, salt: number) => {
        if (deck) paintDeckPosts(ctx, corners);
        else if (water) paintFallSheet(ctx, corners, seed + salt);
        else paintFace(ctx, corners, drop, rock, tone, seed + salt, lipColor, mossy);
    };
    if (dropE > 0) face([at(x + 1, z, top), at(x + 1, z + 1, top), at(x + 1, z + 1, top - dropE), at(x + 1, z, top - dropE)],
        dropE, rock.shade, 0);
    if (dropS > 0) face([at(x, z + 1, top), at(x + 1, z + 1, top), at(x + 1, z + 1, top - dropS), at(x, z + 1, top - dropS)],
        dropS, rock.lit, 1);
}

/** A sheet of falling water over a cliff face, with wet rock at its edges. */
function paintFallSheet(ctx: RasterContext, corners: [Point, Point, Point, Point], seed: number) {
    const [topA, topB, baseB, baseA] = corners;
    const random = farmArtRandom(seed);
    shape(ctx, corners, "#4d5650");
    const inner: [Point, Point, Point, Point] = [lerp(topA, topB, .1), lerp(topA, topB, .9), lerp(baseA, baseB, .94), lerp(baseA, baseB, .06)];
    const gradient = ctx.createLinearGradient(0, Math.min(topA[1], topB[1]), 0, Math.max(baseA[1], baseB[1]));
    gradient.addColorStop(0, "#8fc7c4");
    gradient.addColorStop(.5, "#5f9fa6");
    gradient.addColorStop(1, "#cfeae4");
    shape(ctx, inner, gradient);
    ctx.lineCap = "round";
    for (let i = 0; i < 9; i++) {
        const u = .14 + random() * .72;
        const [ax, ay] = lerp(inner[0], inner[1], u);
        const [bx, by] = lerp(inner[3], inner[2], u);
        const from = random() * .5, to = from + .25 + random() * .45;
        ctx.beginPath();
        ctx.moveTo(ax + (bx - ax) * from, ay + (by - ay) * from);
        ctx.lineTo(ax + (bx - ax) * Math.min(1, to), ay + (by - ay) * Math.min(1, to));
        ctx.strokeStyle = i % 3 ? "#e9f7f290" : "#ffffffd0";
        ctx.lineWidth = .8 + random() * 1.2;
        ctx.stroke();
    }
    // The lip where the stream tips over.
    ctx.beginPath();
    ctx.moveTo(...inner[0]);
    ctx.lineTo(...inner[1]);
    ctx.strokeStyle = "#f4fbf8";
    ctx.lineWidth = 2;
    ctx.stroke();
}

/** Foam and spray where a fall lands on the tile in front of it. */
export function paintFallFoam(ctx: RasterContext, state: Projector, level: number) {
    const region = districts[state.zone]!;
    const random = farmArtRandom(0xf0a + state.zone * 41 + level);
    for (const { tile: [x, z], toward: [dx, dz] } of region.falls) {
        if ((dx <= 0 && dz <= 0) || region.terrain.level(x + dx, z + dz) !== level) continue;
        // The landing edge is the far side of the tile below, which faces the fall.
        const edge = dz ? [projectTile(state, x, z + 1), projectTile(state, x + 1, z + 1)]
            : [projectTile(state, x + 1, z), projectTile(state, x + 1, z + 1)];
        const [ax, ay] = edge[0]!, [bx, by] = edge[1]!;
        for (let i = 0; i < 7; i++) {
            const t = .12 + random() * .76;
            ellipse(ctx, ax + (bx - ax) * t + (dx ? 5 : -2), ay + (by - ay) * t + 4 + random() * 3,
                4 + random() * 6, 1.6 + random() * 1.4, i % 2 ? "#ffffffc8" : "#dff2ecb0", (by - ay) / 40);
        }
    }
}

/** An even blanket of snow over a terrace's tops; routes stay as trodden slush. */
export function paintSnow(ctx: RasterContext, state: Projector, columns: readonly Tile[], depth: number) {
    const { terrain, isPath } = districts[state.zone]!;
    const random = farmArtRandom(0x5a0 + state.zone * 131 + depth);
    // One path per surface so translucent snow never doubles up along tile seams.
    for (const route of [false, true]) {
        ctx.beginPath();
        for (const [x, z] of columns) {
            if (terrain.is(x, z, "water") || isPath(x, z) !== route) continue;
            tracePolygon(ctx, [projectTile(state, x, z), projectTile(state, x + 1, z),
                projectTile(state, x + 1, z + 1), projectTile(state, x, z + 1)]);
        }
        ctx.fillStyle = route ? "#dde5e1a8" : depth > 1 ? "#edf2efea" : "#e6ece9d0";
        ctx.fill();
    }
    const hollows = createMarkBatch(ctx);
    for (const [x, z] of columns) {
        if (terrain.is(x, z, "water") || isPath(x, z)) continue;
        // Wind-carved hollows: faint blue shading, never bright spots.
        for (let i = 0; i < 2; i++) {
            const [px, py] = projectTile(state, x + .2 + random() * .6, z + .2 + random() * .6);
            hollows.ellipse(px, py, 7 + random() * 6, 2 + random() * 1.5, "#b9c9cc38", random() * .6 - .3);
        }
    }
    hollows.flush();
}

/** A subtle rim where a terrace drops away on a side the camera cannot see. */
export function paintBackRims(ctx: RasterContext, state: Projector, columns: readonly Tile[], level: number) {
    const { terrain } = districts[state.zone]!;
    ctx.lineCap = "round";
    for (const [x, z] of columns) {
        if (terrain.kind(x, z) === Ground.Stairs) continue;
        for (const [dx, dz] of [[0, -1], [-1, 0]] as const) {
            if (levelAt(state.zone, x + dx, z + dz) >= level) continue;
            if (terrain.kind(x + dx, z + dz) === Ground.Stairs) continue;
            const a = projectTile(state, x, z);
            const b = dz ? projectTile(state, x + 1, z) : projectTile(state, x, z + 1);
            ctx.beginPath();
            ctx.moveTo(...a);
            ctx.lineTo(...b);
            ctx.strokeStyle = "#3c4e3e54";
            ctx.lineWidth = 1.2;
            ctx.stroke();
            const ia = dz ? projectTile(state, x, z + .07) : projectTile(state, x + .07, z);
            const ib = dz ? projectTile(state, x + 1, z + .07) : projectTile(state, x + .07, z + 1);
            ctx.beginPath();
            ctx.moveTo(...ia);
            ctx.lineTo(...ib);
            ctx.strokeStyle = "#f4efd638";
            ctx.lineWidth = 1.0;
            ctx.stroke();
        }
    }
}

/** Soft contact shadow on lower ground along the foot of a cliff behind it. */
export function paintFootShadows(ctx: RasterContext, state: Projector, level: number) {
    const { terrain, size } = districts[state.zone]!;
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (terrain.level(x, z) !== level) continue;
        for (const [dx, dz] of [[0, -1], [-1, 0]] as const) {
            const higher = levelAt(state.zone, x + dx, z + dz) - level;
            if (higher <= 0 || stairsAscent(state.zone, x, z)?.join() === `${dx},${dz}`) continue;
            // North edge runs along x and fades toward +z; west edge runs along z and fades toward +x.
            const along: Tile = dz ? [1, 0] : [0, 1];
            const inward: Tile = dz ? [0, .42] : [.42, 0];
            const edgeA = projectTile(state, x, z);
            const edgeB = projectTile(state, x + along[0], z + along[1]);
            const inA = projectTile(state, x + inward[0], z + inward[1]);
            const inB = projectTile(state, x + along[0] + inward[0], z + along[1] + inward[1]);
            const gradient = ctx.createLinearGradient(edgeA[0], edgeA[1], inA[0], inA[1]);
            gradient.addColorStop(0, `#1b2a1f${Math.min(9, 4 + higher * 2)}0`);
            gradient.addColorStop(1, "#1b2a1f00");
            shape(ctx, [edgeA, edgeB, inB, inA], gradient);
        }
    }
}
