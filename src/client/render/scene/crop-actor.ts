import { CROP_TILE } from "../../../domain/map";
import { ellipse, projectWorld, type DistrictDraw, type SceneState } from "./projection";
import type { SpriteAtlas } from "./gpu-atlas";
import { bakeSceneSprite } from "./scenery";

const [cropX, cropY] = projectWorld(CROP_TILE[0] + .5, CROP_TILE[1] + .5);
type Context = CanvasRenderingContext2D;

function soil(context: Context, cropX: number, cropY: number) {
    ellipse(context, cropX, cropY + 1, 13, 5, "#4a392980");
    ellipse(context, cropX, cropY - 1, 8, 3.2, "#634934");
}

function stem(context: Context, cropX: number, cropY: number, sway = 0) {
    context.beginPath();
    context.moveTo(cropX - 1.5, cropY);
    context.quadraticCurveTo(cropX - 1.5 + sway * .35, cropY - 14, cropX + sway, cropY - 30);
    context.lineTo(cropX + 1.5 + sway, cropY - 30);
    context.quadraticCurveTo(cropX + 1.5 + sway * .35, cropY - 14, cropX + 1.8, cropY);
    context.closePath();
    context.fillStyle = "#4d7745";
    context.fill();
}

function leaves(context: Context, cropX: number, cropY: number) {
    for (const [lx, ly, rx, ry, rot, fill, tip] of [
        [-7.5, -13, 8.5, 3.6, .48, "#568349", "#7ea95b"],
        [7.5, -17, 8, 3.4, -.52, "#6a9650", "#9cc168"],
        [-5, -22, 6, 2.7, .35, "#74a154", "#a9cc70"],
    ] as const) {
        ellipse(context, cropX + lx, cropY + ly, rx, ry, fill, rot);
        ellipse(context, cropX + lx, cropY + ly - 1, rx * .65, ry * .45, tip, rot);
    }
}

function bloom(context: Context, bx: number, by: number, angle = 0) {
    ellipse(context, bx, by + 1.5, 9.5, 8.5, "#8f5f3244");
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + angle;
        ellipse(context, bx + Math.cos(a) * 5.2, by + Math.sin(a) * 4.5, 4.6, 3.8, i % 2 ? "#e8b458" : "#dfa34a", a);
    }
    ellipse(context, bx, by, 5.2, 4.8, "#f3cf76");
    ellipse(context, bx - 1.2, by - 1.2, 2.5, 2.2, "#fff2bd");
}

function marker(context: Context, x: number, y: number, radius: number) {
    ellipse(context, x, y, radius, radius, "#fff5ca");
    ellipse(context, x, y, 3, 3, "#ac7141");
}

// Bake only once. The GPU moves the leaves and bloom independently of the rooted stem.
function part(width: number, height: number, paint: (ctx: Context, x: number, y: number) => void) {
    let image: HTMLCanvasElement | undefined;
    const scale = 4;
    return (atlas: SpriteAtlas, x: number, y: number, angle = 0, shear = 0) => {
        image ??= bakeSceneSprite(width * scale, height * scale, ctx => {
            ctx.scale(scale, scale);
            paint(ctx, width / 2, height / 2);
        });
        const c = Math.cos(angle), s = Math.sin(angle);
        const rx = width * c, ry = width * s, dx = height * (shear - s), dy = height * c;
        atlas.add(image, [x - (rx + dx) / 2, y - (ry + dy) / 2, rx, ry, dx, dy]);
    };
}

const soilImage = part(30, 14, soil);
const stemImage = part(8, 32, (ctx, x, y) => stem(ctx, x, y + 15));
const leafImage = part(36, 24, (ctx, x, y) => leaves(ctx, x, y + 17));
const flowerImage = part(24, 24, bloom);
const smallMarker = part(20, 20, (ctx, x, y) => marker(ctx, x, y, 6));
const largeMarker = part(20, 20, (ctx, x, y) => marker(ctx, x, y, 9));

/** Keep the harvest cue independent of the flower's sway and pointer state. */
export function cropActor(state: SceneState, now: number): DistrictDraw {
    const sway = state.motion.matches ? 0 : Math.sin(now / 540) * 2.6;
    const show = state.view === "ready" && state.canReachCrop;
    const markerY = cropY - 56 + sway * .8;
    const angle = sway * .02;
    return {
        depth: CROP_TILE[0] + CROP_TILE[1] + 1, tile: CROP_TILE,
        paint() {
            const ctx = state.context;
            soil(ctx, cropX, cropY);
            stem(ctx, cropX, cropY, sway);
            leaves(ctx, cropX + sway * .35, cropY);
            bloom(ctx, cropX + sway, cropY - 33, angle);
            if (show) marker(ctx, cropX, markerY, state.hovered ? 9 : 6);
        },
        atlasPaint(atlas) {
            soilImage(atlas, cropX, cropY);
            stemImage(atlas, cropX + sway / 2, cropY - 15, 0, -sway / 30);
            leafImage(atlas, cropX + sway * .35, cropY - 17);
            flowerImage(atlas, cropX + sway, cropY - 33, angle);
            if (show) (state.hovered ? largeMarker : smallMarker)(atlas, cropX, markerY);
        },
    };
}
