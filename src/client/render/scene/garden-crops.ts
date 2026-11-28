import type { SEEDS } from "../../../domain/map";
import { ellipse } from "./projection";

type Seed = (typeof SEEDS)[number];
type PaintCrop = (ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, seed: Seed) => void;

function stem(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, height: number, color: string) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * .24, y - height * .56, x + dx, y - height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
}

const crops: Record<Seed["name"], PaintCrop> = {
    Sunwheat(ctx, x, y, sway, { color, tip }) {
        for (const [base, lean, height] of [[-5, -4, 22], [4, 5, 25], [0, 0, 30]] as const) {
            const dx = lean + sway, sx = x + base, top = y - height;
            stem(ctx, sx, y, dx, height, "#86814a");
            for (const side of [-1, 1]) {
                ellipse(ctx, sx + side * 3, y - 8, 5, 1.4, "#82924a", side * -.7);
                for (let i = 0; i < 3; i++) ellipse(ctx, sx + dx + side * 1.7, top + i * 2.4, 2.8, 1.3, color, side * -.7);
            }
            ellipse(ctx, sx + dx, top - 1.8, 1.1, 2.8, tip);
        }
    },
    Moonberry(ctx, x, y, sway, { color, tip }) {
        for (const [dx, height] of [[-9, 13], [7, 12], [0, 19]] as const) {
            stem(ctx, x, y, dx + sway, height, "#4f704c");
            ellipse(ctx, x + dx * .64 + sway, y - height + 4, 6.2, 3.5, "#628a58", dx * -.045);
            for (const [ox, oy] of [[-2.4, 0], [2.1, -.6], [0, 3.4]] as const) {
                const bx = x + dx + sway + ox, by = y - height + oy;
                ellipse(ctx, bx, by, 2.8, 2.7, color);
                ellipse(ctx, bx - .6, by - .8, .85, .75, tip);
            }
        }
    },
    "Tea Leaf"(ctx, x, y, sway, { color, tip }) {
        stem(ctx, x, y, sway, 20, "#557747");
        for (const [dx, dy, width, tilt] of [[-7, -7, 7, .4], [8, -10, 8, -.55], [-5, -15, 6, .56], [3, -20, 5.6, -.95]] as const) {
            ellipse(ctx, x + dx + sway * .6, y + dy, width, 3, color, tilt);
            ellipse(ctx, x + dx + sway * .6, y + dy - .7, width * .71, .85, tip, tilt);
        }
    },
    "Lantern Pumpkin"(ctx, x, y, sway, { color, tip }) {
        stem(ctx, x + 6, y, 7 + sway, 6, "#587747");
        ellipse(ctx, x - 8, y - 3, 7.5, 3, "#64854a", .15);
        ellipse(ctx, x + 10 + sway * .4, y - 4, 5.3, 2.6, "#82a35b", -.5);
        ellipse(ctx, x, y - 6.9, 9.7, 6.8, "#a75a39");
        for (const dx of [-4, 4, 0]) ellipse(ctx, x + dx, y - 7, 5.1, 6.6, color, dx * .045);
        ellipse(ctx, x - 1.3, y - 9.5, 2.9, 3.2, tip, .26);
        stem(ctx, x, y - 12, 1.5, 4, "#52673c");
    },
    Starbloom(ctx, x, y, sway, { color, tip }) {
        for (const [lean, height, size] of [[-8, 17, .66], [4, 25, 1]] as const) {
            const dx = lean + sway, cx = x + dx, cy = y - height;
            stem(ctx, x, y, dx, height, "#567b63");
            ellipse(ctx, x + lean * .62, y - 7, 5.5, 1.9, "#629575", lean * -.07);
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
            ellipse(ctx, cx, cy, 2.7 * size, 2.7 * size, tip);
        }
    },
};

/** Identify mature crops by shape without changing the seed index stored in the plot. */
export function paintMatureCrop(ctx: CanvasRenderingContext2D, x: number, y: number, sway: number, seed: Seed) {
    crops[seed.name](ctx, x, y, sway, seed);
}
