import type { ValleyTime } from "../../../domain/valley-events";
import { HEIGHT, WIDTH } from "./projection";

const PAD_X = 96;
const PAD_Y = 72;
const BACKDROP_W = WIDTH + PAD_X * 2;
const BACKDROP_H = HEIGHT + PAD_Y * 2;

const palettes: Record<ValleyTime, {
    skyTop: string;
    skyMid: string;
    mist: string;
    farHill: string;
    midHill: string;
    trees: string;
    cloud: string;
}> = {
    day: {
        skyTop: "#cfe0d2",
        skyMid: "#b4cbb6",
        mist: "#9ab398",
        farHill: "#8ea88f",
        midHill: "#7b987a",
        trees: "#6c8a6c",
        cloud: "#edf3e658",
    },
    golden: {
        skyTop: "#e6cbb0",
        skyMid: "#cfb79f",
        mist: "#a89f86",
        farHill: "#968e7a",
        midHill: "#7f7e68",
        trees: "#6b6f59",
        cloud: "#fae4c464",
    },
    dusk: {
        skyTop: "#6d7d94",
        skyMid: "#7d8898",
        mist: "#6a7b7c",
        farHill: "#5a6d6e",
        midHill: "#4a5f5d",
        trees: "#3e5250",
        cloud: "#b7c4d638",
    },
    starlight: {
        skyTop: "#273348",
        skyMid: "#344457",
        mist: "#3b4f54",
        farHill: "#304448",
        midHill: "#273a3c",
        trees: "#1f3032",
        cloud: "#7d93b024",
    },
};

const cache = new Map<ValleyTime, HTMLCanvasElement>();

function buildBackdrop(time: ValleyTime) {
    const canvas = document.createElement("canvas");
    canvas.width = BACKDROP_W;
    canvas.height = BACKDROP_H;
    const ctx = canvas.getContext("2d")!;
    const p = palettes[time];

    const sky = ctx.createLinearGradient(0, 0, 0, BACKDROP_H);
    sky.addColorStop(0, p.skyTop);
    sky.addColorStop(.42, p.skyMid);
    sky.addColorStop(1, p.mist);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, BACKDROP_W, BACKDROP_H);

    // Soft distant cloud wisps in the upper sky.
    ctx.fillStyle = p.cloud;
    for (const [cx, cy, rx, ry] of [
        [240, 125, 110, 22], [310, 118, 70, 16],
        [780, 95, 130, 24], [855, 102, 80, 15],
        [1060, 155, 95, 18],
    ] as const) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Far rolling valley ridge.
    ctx.fillStyle = p.farHill;
    ctx.beginPath();
    ctx.moveTo(0, BACKDROP_H);
    for (let x = 0; x <= BACKDROP_W; x += 24) {
        const y = 215 + Math.sin(x * .0052 + .6) * 26 + Math.cos(x * .011) * 11;
        ctx.lineTo(x, y);
    }
    ctx.lineTo(BACKDROP_W, BACKDROP_H);
    ctx.closePath();
    ctx.fill();

    // Mid-distance wooded ridge with subtle crown silhouettes.
    ctx.fillStyle = p.midHill;
    ctx.beginPath();
    ctx.moveTo(0, BACKDROP_H);
    for (let x = 0; x <= BACKDROP_W; x += 20) {
        const y = 268 + Math.sin(x * .0065 + 2.1) * 22 + Math.cos(x * .014 + .5) * 9;
        ctx.lineTo(x, y);
    }
    ctx.lineTo(BACKDROP_W, BACKDROP_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = p.trees;
    for (let x = 18; x < BACKDROP_W; x += 28) {
        const ridgeY = 268 + Math.sin(x * .0065 + 2.1) * 22 + Math.cos(x * .014 + .5) * 9;
        const r = 10 + ((x * 17) % 9);
        ctx.beginPath();
        ctx.ellipse(x, ridgeY + 2, r, r * .85, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Soft valley mist wash blending the horizon into the playable meadow.
    const mist = ctx.createLinearGradient(0, 230, 0, BACKDROP_H);
    mist.addColorStop(0, p.mist + "00");
    mist.addColorStop(.45, p.mist + "88");
    mist.addColorStop(1, p.mist);
    ctx.fillStyle = mist;
    ctx.fillRect(0, 230, BACKDROP_W, BACKDROP_H - 230);

    return canvas;
}

/** Paint a cached storybook horizon backdrop with subtle camera parallax. */
export function paintValleyBackdrop(
    context: CanvasRenderingContext2D, time: ValleyTime, camX: number, camY: number,
) {
    let backdrop = cache.get(time);
    if (!backdrop) {
        backdrop = buildBackdrop(time);
        cache.set(time, backdrop);
    }
    const ox = Math.max(-PAD_X, Math.min(PAD_X, (WIDTH / 2 - camX) * .08));
    const oy = Math.max(-PAD_Y, Math.min(PAD_Y, (HEIGHT / 2 - camY) * .06));
    context.drawImage(backdrop, -PAD_X + ox, -PAD_Y + oy);
}
