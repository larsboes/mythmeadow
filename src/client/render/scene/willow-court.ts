import { Market } from "../../../domain/valley-events";
import { courtOutline, gardenWalls, nightStalls, willowParcels } from "../../../domain/willowbank";
import { farmArtRandom } from "./farm-scatter";
import { addPlant } from "./foliage";
import { createMarkBatch } from "./mark-batch";
import { ellipse, projectTile, shape, SX, SY, type Point, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";
import { addWillowBuildings, willowHouseAtNight } from "./willow-buildings";

export const willowStallColors = ["#ba7958", "#6a9295"] as const;

function paintPaving(ctx: CanvasRenderingContext2D, state: SceneState) {
    const at = (x: number, z: number) => projectTile(state, x, z);
    const outline = courtOutline.map(([x, z]) => at(x, z));
    shape(ctx, outline, "#a79f74");
    ctx.save();
    ctx.clip();
    // The paving is worn into the ground rather than laid out as a grid of game tiles.
    const [x, y] = at(4.2, 6.1);
    const wash = ctx.createRadialGradient(x, y, 7, x, y, 145);
    wash.addColorStop(0, "#c2af8b");
    wash.addColorStop(.67, "#c2af8bc0");
    wash.addColorStop(1, "#d9c9a900");
    ctx.fillStyle = wash;
    ctx.fillRect(x - 145, y - 145, 290, 290);
    const random = farmArtRandom(1676);
    const stones = ["#dac6a3b8", "#b39e7e", "#b09c7f", "#c8b797", "#d5c19b", "#9e927780"];
    for (let z = 4.04; z < 9.78; z += .21) {
        const row = Math.round((z - 4.04) / .21);
        for (let x = 2.84 + (row % 2) * .11; x < 6.34; x += .25) {
            const [px, pz] = [x + random() * .10, z + random() * .058];
            const w = .12 + random() * .11, d = .11 + random() * .077;
            if (random() < .17 + Math.max(0, x - 5.28) * .39) continue;
            const corners = [at(px, pz + d * .18), at(px + w * .71, pz), at(px + w, pz + d * .23),
                at(px + w * .95, pz + d * .94), at(px + w * .16, pz + d), at(px - .02, pz + d * .60)];
            shape(ctx, corners, stones[Math.floor(random() * stones.length)]!);
            if (row % 2) {
                ctx.strokeStyle = "#eee0bd50";
                ctx.lineWidth = 1;
                ctx.stroke();
            }
        }
    }
    ctx.restore();
}

function paintWall(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const at = (a: number, b: number, h = 0): Point => [x + (a - b) * SX, y + (a + b) * SY - h];
    const face = (a: number, b: number, low: number, high: number, color: string) =>
        shape(ctx, [at(.09, a, low), at(.09, b, low), at(.09, b, high), at(.09, a, high)], color);
    ellipse(ctx, x + 4, y + 2, 23, 6, "#47583f56", -.44);
    face(-.42, .43, 0, 9, "#766c5e");
    for (const [i, a] of [-.41, -.21, -.03, .18].entries()) {
        face(a, a + .18, 1, 6 + i % 2, i % 2 ? "#a3977c" : "#958877");
        shape(ctx, [at(-.16, a, 9), at(.10, a, 9), at(.10, a + .19, 9), at(-.16, a + .19, 9)], "#b6aa90");
    }
    for (const a of [-.43, .38]) {
        face(a, a + .13, 0, 15, "#9c8f79");
        shape(ctx, [at(-.17, a - .02, 15), at(.13, a - .02, 15), at(.13, a + .16, 15), at(-.17, a + .16, 15)], "#c4b69a");
    }
}

function paintStall(ctx: CanvasRenderingContext2D, x: number, y: number, index: number, variant: number) {
    const color = willowStallColors[index]!;
    const stock = variant & 1, renewed = variant & 2, lit = variant & 4;
    ellipse(ctx, x, y + 2, 23, 8, "#53482d55", -.11);
    const at = (a: number, b: number, h = 0): Point => [x + (a - b) * SX, y + (a + b) * SY - h];
    const face = (left: number, right: number, z: number, low: number, high: number, color: string) =>
        shape(ctx, [at(left, z, low), at(right, z, low), at(right, z, high), at(left, z, high)], color);
    const plane = (left: number, right: number, back: number, front: number, high: number, low: number, color: string) =>
        shape(ctx, [at(left, back, high), at(right, back, high), at(right, front, low), at(left, front, low)], color);
    for (const post of [-.37, .31]) face(post, post + .065, .17, 0, lit ? 36 : 11, "#755641");
    face(-.39, .38, .17, 6, 12, "#87674e");
    plane(-.42, .41, -.12, .2, 13, 13, renewed ? "#c5a378" : "#9a886f");
    if (stock) {
        for (const [i, u] of [-.30, -.06, .18].entries()) {
            const [px, py] = at(u, -.01, 15);
            if (!index) {
                ellipse(ctx, px, py + 1, 5.7, 3, "#826044");
                for (const dx of [-2.3, 0, 2.4]) ellipse(ctx, px + dx, py - 1 - (dx === 0 ? 1 : 0), 2.0, 2.1,
                    i === 1 ? "#d5ab54" : i === 2 ? "#8eab6b" : "#be7756");
            } else {
                plane(u - .105, u + .09, -.10, .13, 17 + i, 17 + i, i === 1 ? "#c0a7ae" : i === 2 ? "#b7bd8c" : "#5d8c9a");
                face(u - .105, u + .09, .13, 10 - i, 17 + i, i === 1 ? "#9c7c8a" : i === 2 ? "#8c9d70" : "#517981");
            }
        }
    }
    if (lit) {
        for (let i = 0; i < 7; i++) {
            const a = -.47 + i * .135, b = a + .135;
            plane(a, b, -.29, .29, 43, 37, i % 2 ? "#ddc49a" : color);
            face(a, b, .29, 33, 37, i % 2 ? "#b9a180" : color);
        }
        const [lx, ly] = at(-.31, .19, 27);
        ellipse(ctx, lx, ly, 17, 15, "#fbcf823e");
        ellipse(ctx, lx, ly, 2.9, 4.3, "#ffe5a7");
    } else if (renewed) {
        // During the day a folded awning makes the restoration visible without implying the night market is open.
        face(-.40, .38, -.091, 14, 20, color);
    }
}

/** Cobblestones and enclosure are fixed; stateful market art uses finite cached variants. */
export function addWillowCourt(state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[]) {
    paintPaving(ground, state);
    const lit = () => state.market === Market.Open && willowHouseAtNight(state);
    addWillowBuildings(state, layers, lit);
    const shadows = createMarkBatch(ground);
    for (const [i, [x, z]] of gardenWalls.entries()) {
        addPlant(state, shadows, layers, [x + .25, z + .34], 16, i ? "bramble" : "flowering", 768 + i);
        addScenery(state, layers, [x + .60, z + .50], 24, 28, 30, 13, paintWall);
    }
    for (const [i, [x, z]] of nightStalls.entries()) {
        const stock = i ? Market.Dye : Market.Produce;
        addScenery(state, layers, [x + .51, z + .49], 41, 58, 36, 16,
            (ctx, px, py, variant) => paintStall(ctx, px, py, i, variant),
            () => Number(Boolean(state.market & stock)) | (state.market & Market.Trial ? 2 : 0) | (lit() ? 4 : 0));
    }
    for (const { door: [x, z] } of [willowParcels.salon, willowParcels.bistro]) {
        addPlant(state, shadows, layers, [x - .19, z + .94], 12, "flowering", z * 34);
    }
    shadows.flush();
}