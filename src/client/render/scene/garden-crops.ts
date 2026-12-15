import type { SEEDS } from "../../../domain/map";
import { ellipse } from "./projection";

type Seed = (typeof SEEDS)[number];
type PaintCrop = (ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, seed: Seed) => void;

function stem(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, height: number, color: string, width = 1.5) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * .24, y - height * .56, x + dx, y - height);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.stroke();
}

/** A pointed leaf from its base along `angle` (radians, 0 = right), with a lighter upper half and a midrib. */
export function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, length: number, width: number,
    angle: number, dark: string, light: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * .45, -width, length, 0);
    ctx.quadraticCurveTo(length * .45, width, 0, 0);
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * .45, -width, length, 0);
    ctx.closePath();
    ctx.fillStyle = light;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(length * .08, 0);
    ctx.lineTo(length * .85, 0);
    ctx.strokeStyle = "#2f4a2a55";
    ctx.lineWidth = .6;
    ctx.stroke();
    ctx.restore();
}

/** Two seed leaves, then a true leaf pair once `stage` is 2. */
export function paintSprout(ctx: CanvasRenderingContext2D, x: number, y: number, stage: number, sway: number) {
    const height = stage >= 2 ? 9 : 5;
    stem(ctx, x, y, sway * .4, height, "#5b7f45", 1.3);
    const tx = x + sway * .4, ty = y - height;
    leaf(ctx, tx, ty, 6, 2.4, Math.PI + .5, "#5d8b4b", "#7fae5e");
    leaf(ctx, tx, ty, 6, 2.4, -.5, "#6f9c52", "#a3c972");
    if (stage >= 2) {
        leaf(ctx, x + sway * .2, y - 4, 7, 2.6, Math.PI + .2, "#4f7a42", "#6f9c52");
        leaf(ctx, x + sway * .2, y - 4.5, 7, 2.6, -.2, "#5d8b4b", "#8db866");
    }
}

/** A wheat ear: overlapping kernels up the stalk tip, with fine awns. */
function wheatEar(ctx: CanvasRenderingContext2D, x: number, y: number, lean: number, color: string, tip: string) {
    for (let i = 0; i < 5; i++) {
        const ky = y + i * 2.1, kx = x - lean * i * .12;
        for (const side of [-1, 1]) {
            ellipse(ctx, kx + side * 1.3, ky, 1.7, 1.15, i % 2 ? color : "#d3a23c", side * -.6);
            ctx.beginPath();
            ctx.moveTo(kx + side * 2, ky - .6);
            ctx.lineTo(kx + side * 4.4 + lean * .2, ky - 3.4);
            ctx.strokeStyle = "#e9d38a99";
            ctx.lineWidth = .45;
            ctx.stroke();
        }
    }
    ellipse(ctx, x + lean * .1, y - 1.6, 1, 2.2, tip);
}

const crops: Record<Seed["name"], PaintCrop> = {
    Sunwheat(ctx, x, y, sway, { color, tip }) {
        for (const [base, lean, height] of [[-6, -5, 21], [5, 6, 23], [-2, -1, 27], [2, 3, 29], [0, 0, 25]] as const) {
            const dx = lean + sway, sx = x + base;
            stem(ctx, sx, y, dx, height, "#9a8d4e", 1.2);
            leaf(ctx, sx, y - 5, 8, 1.4, lean < 0 ? Math.PI + .9 : -.9, "#7f8f46", "#9aac58");
            wheatEar(ctx, sx + dx, y - height - 9, dx, color, tip);
        }
    },
    Moonberry(ctx, x, y, sway, { color, tip }) {
        // Broad back leaves, then the clusters on short stems, then two front leaves.
        for (const [angle, length] of [[-2.5, 15], [-.65, 15], [-1.6, 16], [-2.05, 13], [-1.1, 13]] as const) {
            leaf(ctx, x + sway * .5, y - 4, length, 5, angle, "#3f6141", "#5e8a58");
        }
        for (const [dx, dy] of [[-8, -12], [8, -13], [1, -20]] as const) {
            stem(ctx, x, y - 4, dx + sway, -dy - 4, "#4f704c", 1);
            for (const [ox, oy] of [[-1.9, 0], [1.9, -.4], [0, 2.3]] as const) {
                const bx = x + dx + sway + ox, by = y + dy + oy;
                ellipse(ctx, bx, by, 2.2, 2.1, color);
                ellipse(ctx, bx + .5, by + .6, 1.3, 1.1, "#4c5088");
                ellipse(ctx, bx - .6, by - .7, .75, .65, tip);
            }
        }
        for (const angle of [Math.PI - .2, .2]) leaf(ctx, x, y - 2, 11, 3.8, angle, "#4f7a4c", "#78a468");
    },
    "Tea Leaf"(ctx, x, y, sway, { color, tip }) {
        // A low shrub: woody stems fan out, glossy leaves pair along them, a pale bud on top.
        for (const lean of [-7, 0, 7]) stem(ctx, x, y, lean + sway * .6, 16 - Math.abs(lean) * .4, "#5a5034", 1.1);
        const leaves = [[Math.PI + .3, 11, 4, -5], [-.3, 11, 4, 5], [Math.PI + .7, 11, 9, -6], [-.7, 11, 9, 6],
            [Math.PI + 1, 10, 13, -3], [-1, 10, 13, 3], [Math.PI + .5, 9, 15, -1], [-.5, 9, 15, 1]] as const;
        for (const [angle, length, rise, shift] of leaves) {
            leaf(ctx, x + shift + sway * rise / 20, y - rise, length, 3.4, angle, color, tip);
        }
        leaf(ctx, x + sway * .8, y - 16, 6, 2, -1.75, "#7fbf7a", "#c8eaa4");
    },
    "Lantern Pumpkin"(ctx, x, y, sway, { color, tip }) {
        leaf(ctx, x - 4, y - 2, 13, 5.5, Math.PI + .15, "#4f7340", "#6c9150");
        leaf(ctx, x + 5, y - 3, 12, 5, -.35 + sway * .02, "#5d8146", "#82a35b");
        ellipse(ctx, x, y - 6.6, 10.6, 7.2, "#9a4f31");
        for (const [dx, width] of [[-5.5, 4.6], [5.5, 4.6], [-2.4, 4.4], [2.4, 4.4], [0, 4]] as const) {
            ellipse(ctx, x + dx, y - 7, width, 6.8, color, dx * .04);
        }
        for (const dx of [-3.9, 0, 3.9]) {
            ctx.beginPath();
            ctx.moveTo(x + dx * .8, y - 13);
            ctx.quadraticCurveTo(x + dx * 1.15, y - 7, x + dx * .8, y - 1);
            ctx.strokeStyle = "#9a4f3166";
            ctx.lineWidth = .8;
            ctx.stroke();
        }
        ellipse(ctx, x - 3, y - 10, 2.6, 2.2, tip, .3);
        stem(ctx, x, y - 13, 1.8 + sway * .3, 4.5, "#52673c", 2);
        ctx.beginPath();
        ctx.moveTo(x + 1.5, y - 16);
        ctx.bezierCurveTo(x + 7, y - 19, x + 8, y - 13, x + 5, y - 14);
        ctx.strokeStyle = "#6f8f4a";
        ctx.lineWidth = .8;
        ctx.stroke();
    },
    Starbloom(ctx, x, y, sway, { color, tip }) {
        for (const [lean, height, size] of [[-8, 17, .66], [4, 25, 1]] as const) {
            const dx = lean + sway, cx = x + dx, cy = y - height;
            stem(ctx, x, y, dx, height, "#567b63");
            leaf(ctx, x + lean * .3, y - 6, 8, 2.4, lean < 0 ? Math.PI + .4 : -.4, "#4f8566", "#6fa580");
            ctx.beginPath();
            for (let point = 0; point < 10; point++) {
                const angle = -Math.PI / 2 + point * Math.PI / 5;
                const radius = (point % 2 ? 4 : 9) * size;
                ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
            }
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = "#594773";
            ctx.lineWidth = 1;
            ctx.stroke();
            ellipse(ctx, cx, cy + 1 * size, 5 * size, 3.2 * size, "#ffffff22");
            ellipse(ctx, cx, cy, 2.7 * size, 2.7 * size, tip);
        }
    },
};

/** Identify mature crops by shape without changing the seed index stored in the plot. */
export function paintMatureCrop(ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, seed: Seed) {
    ellipse(ctx, x + 2, y + .5, 11, 3.6, "#2e221844");
    crops[seed.name](ctx, x, y, sway, seed);
}
