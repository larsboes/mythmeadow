import type { GladeFeature } from "../../../domain/meadow-gen";
import { ellipse, projectTile, shape, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";

function paintPond(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    ellipse(ctx, x, y + 1, 18, 9, "#788f59");
    ellipse(ctx, x, y + 1, 15.5, 7.5, "#6b5f49");
    const water = ctx.createLinearGradient(x - 14, y - 6, x + 14, y + 6);
    water.addColorStop(0, "#35767b");
    water.addColorStop(.55, "#4c9691");
    water.addColorStop(1, "#82b8a3");
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.ellipse(x, y + 1.5, 13.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ellipse(ctx, x - 3.5, y + .2, 6, 1.4, "#c5e4d678", -.2);
    if (variant !== 1) {
        ellipse(ctx, x + 4.5, y + 2, 3.6, 1.8, "#568a57", .2);
        ellipse(ctx, x + 5, y + 1.5, 1.4, 1.1, "#f4d7dd");
    }
}

function paintWildflowers(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    const palette = variant === 0
        ? ["#f3dfad", "#e8a898", "#fff3c8"]
        : variant === 1 ? ["#d7c4e8", "#f1dc96", "#a8d2c2"]
        : ["#f6c2b8", "#e8d68a", "#c8d9f0"];
    for (const [dx, dy, c] of [
        [-9, 2, 0], [-4, -3, 1], [3, -4, 2], [9, 1, 0], [4, 4, 1], [-3, 3, 2], [0, 0, 0],
    ] as const) {
        ellipse(ctx, x + dx, y + dy + 1, 2.2, 1.1, "#4f7548");
        ellipse(ctx, x + dx, y + dy - 1, 1.9, 1.5, palette[c]!);
        ellipse(ctx, x + dx, y + dy - 1.2, .7, .6, "#fff5c8");
    }
}

function paintBoulder(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    ellipse(ctx, x + 2, y + 2, 14, 6, "#2c423052");
    shape(ctx, [
        [x - 11, y + 1], [x - 9, y - 8 - variant], [x - 2, y - 12 - variant],
        [x + 8, y - 9], [x + 11, y], [x + 3, y + 4], [x - 6, y + 3],
    ], "#7a8078");
    shape(ctx, [
        [x - 9, y - 8 - variant], [x - 2, y - 12 - variant], [x + 6, y - 9],
        [x + 1, y - 4], [x - 6, y - 5],
    ], "#9da39a");
    ellipse(ctx, x - 2, y - 8 - variant, 6.5, 3, "#5a824e", -.18);
    ellipse(ctx, x - 3, y - 9 - variant, 3.8, 1.6, "#7ca661", -.18);
}

function paintLog(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    ellipse(ctx, x + 1, y + 2, 15, 5.5, "#2c42304d");
    const tilt = variant === 1 ? -.24 : .24;
    ellipse(ctx, x, y - 2, 13, 4.4, "#674a35", tilt);
    ellipse(ctx, x, y - 3.2, 11.5, 2.2, "#876347", tilt);
    ellipse(ctx, x + (variant === 1 ? -11 : 11), y - 1, 3.2, 4, "#b8956a");
    ellipse(ctx, x - 2, y - 5.5, 4.5, 2, "#59814c", tilt);
    ellipse(ctx, x + 3, y - 4.5, 2.4, 1.4, "#e6c687");
}

function paintHill(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    const h = 24 + variant * 5;
    ellipse(ctx, x + 3, y + 3, 27, 11, "#2b423048");
    // Rocky bluff base
    shape(ctx, [
        [x - 24, y + 1], [x - 20, y - h * .65], [x - 6, y - h],
        [x + 9, y - h * .92], [x + 22, y - h * .55], [x + 24, y + 2],
        [x + 6, y + 7], [x - 10, y + 6],
    ], "#767c72");
    // Sunlit stone facet
    shape(ctx, [
        [x - 20, y - h * .65], [x - 6, y - h], [x + 4, y - h * .5],
        [x - 4, y + 3], [x - 18, y + 1],
    ], "#999e94");
    // Grass & moss crest cap
    shape(ctx, [
        [x - 21, y - h * .58], [x - 14, y - h * .92], [x - 3, y - h - 2],
        [x + 11, y - h * .95], [x + 21, y - h * .52], [x + 8, y - h * .35],
        [x - 6, y - h * .38],
    ], "#5b854d");
    ellipse(ctx, x - 4, y - h * .76, 11, 4.2, "#83ab5f", -.12);
    ellipse(ctx, x + 9, y - h * .68, 5, 3, "#496d43");
}

function paintFern(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    ellipse(ctx, x, y + 1, 9, 3.5, "#324d3648");
    for (const [dx, dy, rot, color] of [
        [-6, -3, -.45, "#477346"], [6, -3, .45, "#59894f"],
        [-3, -6, -.2, "#6ea059"], [3, -6, .2, "#87b568"],
    ] as const) {
        ellipse(ctx, x + dx, y + dy - variant * .4, 5.2, 2.1, color, rot);
    }
}

function paintStump(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    ellipse(ctx, x + 1, y + 2, 11, 4.5, "#2b42304d");
    shape(ctx, [[x - 7, y + 1], [x - 6, y - 9 - variant], [x + 6, y - 9 - variant], [x + 7, y + 1]], "#684934");
    shape(ctx, [[x - 6, y - 9 - variant], [x, y - 9 - variant], [x - 1, y + 1], [x - 7, y + 1]], "#876347");
    ellipse(ctx, x, y - 9.5 - variant, 6, 2.6, "#c4a373");
    ellipse(ctx, x + 5, y - 3, 2.6, 1.5, "#e6c889");
}

function paintStairs(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ellipse(ctx, x, y + 1, 13, 5.5, "#3d4f3d44");
    for (let step = 0; step < 4; step++) {
        const sy = y + 3 - step * 3.5;
        const w = 11 - step * .8;
        shape(ctx, [
            [x - w, sy], [x + w, sy], [x + w - 1, sy - 2.8], [x - w + 1, sy - 2.8],
        ], step % 2 ? "#9a9586" : "#aba492");
        shape(ctx, [
            [x - w, sy], [x + w, sy], [x + w, sy + 1.4], [x - w, sy + 1.4],
        ], "#69655c");
    }
}

function paintWaterfall(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ellipse(ctx, x, y + 4, 24, 10, "#2c464855");
    // Rocky cliff behind the cascade
    shape(ctx, [
        [x - 22, y + 2], [x - 19, y - 34], [x - 5, y - 40],
        [x + 12, y - 37], [x + 21, y - 24], [x + 22, y + 3],
    ], "#6b736e");
    shape(ctx, [
        [x - 19, y - 34], [x - 5, y - 40], [x - 2, y - 16], [x - 18, y - 2],
    ], "#8e968f");
    shape(ctx, [
        [x - 20, y - 32], [x - 6, y - 41], [x + 12, y - 38], [x + 18, y - 26], [x - 3, y - 24],
    ], "#5a854e");
    // Cascading water sheet
    const flow = ctx.createLinearGradient(x, y - 30, x, y + 4);
    flow.addColorStop(0, "#6eb5b8");
    flow.addColorStop(.5, "#4f989e");
    flow.addColorStop(1, "#bfe8e2");
    shape(ctx, [
        [x - 7, y - 29], [x + 7, y - 29], [x + 10, y + 3], [x - 9, y + 3],
    ], flow);
    for (const [dx, h] of [[-4, 24], [0, 28], [4, 22]] as const) {
        shape(ctx, [[x + dx - 1, y - h], [x + dx + 1, y - h], [x + dx + 1.5, y + 1], [x + dx - 1.5, y + 1]], "#e6f8f4aa");
    }
    // Foam splash at the base
    ellipse(ctx, x, y + 4, 13, 4.5, "#d8f2ec");
    ellipse(ctx, x - 5, y + 3, 5, 2.5, "#ffffffcc");
    ellipse(ctx, x + 6, y + 3.5, 4.5, 2.2, "#ffffffcc");
}

/** Paint procedural glade ponds, wildflowers, rocky hills, stairs, waterfalls, ferns, stumps, boulders, and logs. */
export function paintGladeFeatures(
    state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[], features: readonly GladeFeature[],
) {
    for (const { kind, tile, variant } of features) {
        const [x, y] = projectTile(state, tile[0] + .5, tile[1] + .5);
        if (kind === "pond") {
            paintPond(ground, x, y, variant);
        } else if (kind === "wildflowers") {
            paintWildflowers(ground, x, y, variant);
        } else if (kind === "fern") {
            paintFern(ground, x, y, variant);
        } else if (kind === "stairs") {
            paintStairs(ground, x, y);
        } else if (kind === "waterfall") {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 26, 44, 26, 12,
                (ctx, px, py) => paintWaterfall(ctx, px, py));
        } else if (kind === "hill") {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 28, 36, 28, 12,
                (ctx, px, py) => paintHill(ctx, px, py, variant));
        } else if (kind === "stump") {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 12, 16, 12, 6,
                (ctx, px, py) => paintStump(ctx, px, py, variant));
        } else if (kind === "boulder") {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 16, 18, 16, 8,
                (ctx, px, py) => paintBoulder(ctx, px, py, variant));
        } else {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 18, 14, 18, 8,
                (ctx, px, py) => paintLog(ctx, px, py, variant));
        }
    }
}
