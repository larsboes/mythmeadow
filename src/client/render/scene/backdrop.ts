import type { ValleyTime } from "../../../domain/valley-events";
import { HEIGHT, WIDTH } from "./projection";
import { drawingCanvas } from "../canvas";

const PAD_X = 96;
const PAD_Y = 72;
const BACKDROP_W = WIDTH + PAD_X * 2;
const BACKDROP_H = HEIGHT + PAD_Y * 2;
/** Raster texels per scene pixel. The sky and clouds are soft gradients, so linear upscaling hides it. */
const BACKDROP_SCALE = .5;

/** Sky over a sea of cloud: everything beyond the districts is visibly not (yet) land. */
export const skyPalettes: Readonly<Record<ValleyTime, { skyTop: string; skyLow: string; cloud: string; shade: string; glow: string }>> = {
    day: { skyTop: "#b9d3d8", skyLow: "#dfe9e2", cloud: "#f4f7f1", shade: "#c5d3cf", glow: "#fff8e2" },
    golden: { skyTop: "#e0c3a6", skyLow: "#f1dcc0", cloud: "#fbeedb", shade: "#dcc0a6", glow: "#ffe6b8" },
    dusk: { skyTop: "#5f6f8c", skyLow: "#8a93a6", cloud: "#b7bfcd", shade: "#7c879b", glow: "#d9c3c6" },
    starlight: { skyTop: "#1f2a40", skyLow: "#2f3c52", cloud: "#56647a", shade: "#3a475c", glow: "#8090b0" },
};

const cache = new Map<ValleyTime, HTMLCanvasElement>();

function seeded(seed: number) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 0x100000000;
    };
}

function cloudBank(ctx: CanvasRenderingContext2D, y: number, height: number, color: string, shade: string, alpha: number, seed: number) {
    const random = seeded(seed);
    for (let x = -60; x < BACKDROP_W + 60; x += 34 + random() * 46) {
        const r = height * (.55 + random() * .6);
        const cy = y + (random() - .5) * height * .5;
        for (const [dx, dy, scale, tint, a] of [[8, r * .3, 1.12, shade, alpha * .7], [0, 0, 1, color, alpha]] as const) {
            const gradient = ctx.createRadialGradient(x + dx, cy + dy - r * .2, r * .08, x + dx, cy + dy, r * scale);
            const hex = (value: number) => Math.round(value * 255).toString(16).padStart(2, "0");
            gradient.addColorStop(0, tint + hex(a));
            gradient.addColorStop(.6, tint + hex(a * .75));
            gradient.addColorStop(1, tint + "00");
            ctx.fillStyle = gradient;
            ctx.fillRect(x + dx - r * scale, cy + dy - r * scale, r * scale * 2, r * scale * 2);
        }
    }
}

function buildBackdrop(time: ValleyTime) {
    const { canvas, context: ctx } = drawingCanvas(Math.ceil(BACKDROP_W * BACKDROP_SCALE), Math.ceil(BACKDROP_H * BACKDROP_SCALE));
    ctx.scale(BACKDROP_SCALE, BACKDROP_SCALE);
    const p = skyPalettes[time];
    const sky = ctx.createLinearGradient(0, 0, 0, BACKDROP_H);
    sky.addColorStop(0, p.skyTop);
    sky.addColorStop(.55, p.skyLow);
    sky.addColorStop(1, p.cloud);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, BACKDROP_W, BACKDROP_H);
    const glow = ctx.createRadialGradient(BACKDROP_W * .7, BACKDROP_H * .2, 10, BACKDROP_W * .7, BACKDROP_H * .2, BACKDROP_W * .55);
    glow.addColorStop(0, p.glow + "66");
    glow.addColorStop(1, p.glow + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, BACKDROP_W, BACKDROP_H);
    // Banks stack toward the viewer: thin and pale far away, full and bright close by.
    const rows = 7;
    for (let row = 0; row < rows; row++) {
        const t = row / (rows - 1);
        cloudBank(ctx, 120 + t * (BACKDROP_H - 120), 26 + t * 46, p.cloud, p.shade, .5 + t * .45, 977 + row * 131);
    }
    return canvas;
}

/** Backdrop size in scene pixels and parallax padding, without building a canvas. */
export const backdropSize = { width: BACKDROP_W, height: BACKDROP_H, padX: PAD_X, padY: PAD_Y } as const;

/** Return the cached cloud-sea backdrop canvas and its parallax padding for Canvas or WebGL compositing. */
export function valleyBackdrop(time: ValleyTime) {
    let backdrop = cache.get(time);
    if (!backdrop) {
        backdrop = buildBackdrop(time);
        cache.set(time, backdrop);
    }
    return { canvas: backdrop, padX: PAD_X, padY: PAD_Y };
}

/** Free a cached canvas once a GPU texture holds its pixels. Canvas painting builds it again on demand. */
export function releaseValleyBackdrop(time: ValleyTime) {
    const backdrop = cache.get(time);
    if (!backdrop) return;
    backdrop.width = 0;
    cache.delete(time);
}

/** Paint a cached cloud-sea backdrop with subtle camera parallax. */
export function paintValleyBackdrop(
    context: CanvasRenderingContext2D, time: ValleyTime, camX: number, camY: number,
) {
    const { canvas: backdrop } = valleyBackdrop(time);
    const ox = Math.max(-PAD_X, Math.min(PAD_X, (WIDTH / 2 - camX) * .08));
    const oy = Math.max(-PAD_Y, Math.min(PAD_Y, (HEIGHT / 2 - camY) * .06));
    context.drawImage(backdrop, -PAD_X + ox, -PAD_Y + oy, BACKDROP_W, BACKDROP_H);
}
