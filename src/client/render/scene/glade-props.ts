import type { GladeFeature } from "../../../domain/meadow-gen";
import { paintCrag } from "./crags";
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

function paintLog(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) {
    ellipse(ctx, x + 1, y + 2, 15, 5.5, "#2c42304d");
    const tilt = variant === 1 ? -.24 : .24;
    ellipse(ctx, x, y - 2, 13, 4.4, "#674a35", tilt);
    ellipse(ctx, x, y - 3.2, 11.5, 2.2, "#876347", tilt);
    ellipse(ctx, x + (variant === 1 ? -11 : 11), y - 1, 3.2, 4, "#b8956a");
    ellipse(ctx, x - 2, y - 5.5, 4.5, 2, "#59814c", tilt);
    ellipse(ctx, x + 3, y - 4.5, 2.4, 1.4, "#e6c687");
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

/** Paint procedural glade ponds, wildflowers, rocky hills, ferns, stumps, boulders, and logs. */
export function paintGladeFeatures(
    state: SceneState, ground: CanvasRenderingContext2D, layers: TerrainLayer[], features: readonly GladeFeature[],
) {
    const zone = state.zone;
    for (const { kind, tile, variant } of features) {
        const [x, y] = projectTile(state, tile[0] + .5, tile[1] + .5);
        if (kind === "pond") {
            paintPond(ground, x, y, variant);
        } else if (kind === "wildflowers") {
            paintWildflowers(ground, x, y, variant);
        } else if (kind === "fern") {
            paintFern(ground, x, y, variant);
        } else if (kind === "hill" || kind === "boulder") {
            const size = kind === "hill" ? .88 : .47;
            const seed = zone * 947 + tile[0] * 211 + tile[1] * 677 + variant * 31;
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 40 * size, 55 * size, 40 * size, 16 * size,
                (ctx, px, py) => paintCrag(ctx, px, py, zone, seed, false, false, size));
        } else if (kind === "stump") {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 12, 16, 12, 6,
                (ctx, px, py) => paintStump(ctx, px, py, variant));

        } else {
            addScenery(state, layers, [tile[0] + .5, tile[1] + .5], 18, 14, 18, 8,
                (ctx, px, py) => paintLog(ctx, px, py, variant));
        }
    }
}
