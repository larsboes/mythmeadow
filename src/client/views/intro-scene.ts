import { drawIntroForeground } from "./intro-foreground";
import type { IntroMood } from "./intro-story";

export interface IntroLayout {
    w: number;
    h: number;
    scale: number;
    px: number;
    py: number;
    t: number;
    cottageX: number;
    cottageY: number;
    lanternX: number;
    lanternY: number;
    creekX: number;
    creekY: number;
    mood: IntroMood;
}

export function createIntroLayout(w: number, h: number, px: number, py: number, t: number, mood: IntroMood): IntroLayout {
    return {
        w,
        h,
        scale: Math.max(0.58, Math.min(w / 1040, h / 480)),
        px,
        py,
        t,
        cottageX: w * 0.77 + px * 0.65,
        cottageY: h * 0.43 + py * 0.55,
        lanternX: w * 0.49 + px * 0.8,
        lanternY: h * 0.47 + py * 0.65,
        creekX: w * 0.24 + px * 0.72,
        creekY: h * 0.56 + py * 0.7,
        mood,
    };
}

function drawSkyAndSun(ctx: CanvasRenderingContext2D, layout: IntroLayout, clouds: readonly Cloud[]) {
    const { w, h, px, py, t } = layout;
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
    sky.addColorStop(0, "#193330");
    sky.addColorStop(0.38, "#386152");
    sky.addColorStop(0.72, "#97ae80");
    sky.addColorStop(1, "#eccb89");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Rising golden-hour sun halo
    const sunX = w * 0.69 + px * 0.28;
    const sunY = h * (0.34 + layout.mood.sunLift) + py * 0.22;
    const pulse = 1 + Math.sin(t * 0.0012) * 0.04;
    const halo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 210 * layout.scale * pulse);
    halo.addColorStop(0, "#fff8d6f0");
    halo.addColorStop(0.22, "#ffe59c99");
    halo.addColorStop(0.55, "#f5cc7b33");
    halo.addColorStop(1, "#f5cc7b00");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 210 * layout.scale * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Soft diagonal sunbeams across the valley
    ctx.save();
    for (let i = 0; i < 3; i++) {
        const beamAlpha = (0.045 + 0.02 * Math.sin(t * 0.0009 + i * 1.7)) * layout.mood.beamAlpha;
        const grad = ctx.createLinearGradient(sunX, sunY, sunX - 240 - i * 110, h * 0.82);
        grad.addColorStop(0, `rgba(255, 242, 196, ${beamAlpha * 1.6})`);
        grad.addColorStop(1, "rgba(255, 242, 196, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sunX - 18 + i * 16, sunY);
        ctx.lineTo(sunX + 22 + i * 18, sunY);
        ctx.lineTo(sunX - 180 - i * 130, h * 0.85);
        ctx.lineTo(sunX - 310 - i * 130, h * 0.85);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();

    // Drifting storybook cloud banks
    for (const cloud of clouds) {
        const cx = ((cloud.x + t * cloud.speed) % (w + 260)) - 130 + px * cloud.depth;
        const cy = cloud.y * (h / 480) + py * (cloud.depth * 0.5);
        const cw = cloud.w * layout.scale;
        ctx.fillStyle = cloud.tint;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 5 * layout.scale, cw * .28, 19 * layout.scale, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - cw * 0.28, cy + 4 * layout.scale, cw * 0.34, 11 * layout.scale, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + cw * 0.3, cy + 5 * layout.scale, cw * 0.36, 11 * layout.scale, 0, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawTerracedHills(ctx: CanvasRenderingContext2D, layout: IntroLayout) {
    const { w, h, px, py } = layout;

    // Far ridge + Mistwood pine silhouettes
    ctx.fillStyle = "#2b4e40";
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 32; x += 32) {
        const ridge = h * 0.40 + Math.sin(x * 0.0065 + 0.7) * 24 + Math.cos(x * 0.014) * 9;
        ctx.lineTo(x, ridge + py * 0.35);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Distant pines along the left ridge
    ctx.fillStyle = "#244437";
    for (let i = 0; i < 9; i++) {
        const tx = w * (0.04 + i * 0.045) + px * 0.35;
        const ty = h * 0.39 + Math.sin(tx * 0.0065 + 0.7) * 20 + py * 0.35;
        const th = (18 + (i % 3) * 7) * layout.scale;
        ctx.beginPath();
        ctx.moveTo(tx, ty - th);
        ctx.lineTo(tx - th * 0.42, ty + 4);
        ctx.lineTo(tx + th * 0.42, ty + 4);
        ctx.closePath();
        ctx.fill();
    }

    // Mid-ground terraced meadow hill
    ctx.fillStyle = "#2f5741";
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 28; x += 28) {
        const hill = h * 0.47 + Math.sin(x * 0.0075 + 2.1) * 18 - (x > w * 0.58 ? 14 : 0);
        ctx.lineTo(x, hill + py * 0.55);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Sunlit terrace rim highlight
    ctx.strokeStyle = "#7da26c55";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= w + 28; x += 28) {
        const hill = h * 0.47 + Math.sin(x * 0.0075 + 2.1) * 18 - (x > w * 0.58 ? 14 : 0);
        if (x === 0) ctx.moveTo(x, hill + py * 0.55);
        else ctx.lineTo(x, hill + py * 0.55);
    }
    ctx.stroke();

    // Main valley meadow slope
    const meadow = ctx.createLinearGradient(0, h * 0.48, 0, h);
    meadow.addColorStop(0, "#3b6848");
    meadow.addColorStop(0.45, "#274b38");
    meadow.addColorStop(1, "#162d22");
    ctx.fillStyle = meadow;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 28; x += 28) {
        const slope = h * 0.54 + Math.sin(x * 0.008 + 0.4) * 12 + py * 0.7;
        ctx.lineTo(x, slope);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
}

function drawCreekAndPath(ctx: CanvasRenderingContext2D, layout: IntroLayout) {
    const { w, h, px, py, t, scale } = layout;

    // Shimmering creek curving from mid-left toward foreground left
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.14 + px * 0.6, h * 0.49 + py * 0.6);
    ctx.bezierCurveTo(w * 0.26 + px * 0.65, h * 0.53 + py * 0.65, w * 0.18 + px * 0.72, h * 0.63 + py * 0.72, w * 0.34 + px * 0.8, h * 0.74 + py * 0.8);
    ctx.bezierCurveTo(w * .47, h * .82, w * .09, h * .88, w * .12, h);
    ctx.lineTo(w * .42, h);
    ctx.bezierCurveTo(w * .35, h * .91, w * .60, h * .84, w * .45 + px * .8, h * .74 + py * .8);
    ctx.bezierCurveTo(w * 0.29 + px * 0.72, h * 0.63 + py * 0.72, w * 0.34 + px * 0.65, h * 0.53 + py * 0.65, w * 0.19 + px * 0.6, h * 0.49 + py * 0.6);
    ctx.closePath();
    const water = ctx.createLinearGradient(w * 0.15, h * 0.5, w * 0.4, h * 0.72);
    water.addColorStop(0, "#4c837d");
    water.addColorStop(0.5, "#6aa49a");
    water.addColorStop(1, "#41736d");
    ctx.fillStyle = water;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Animated water shimmer lines
    ctx.strokeStyle = "#d9f4e677";
    ctx.lineWidth = 1.4 * scale;
    for (let i = 0; i < 6; i++) {
        const drift = (t * 0.015 + i * 28) % 90;
        const rx = w * (0.20 + i * 0.025) + px * 0.68 + Math.sin(t * 0.002 + i) * 5;
        const ry = h * 0.52 + drift * 0.9 * scale + py * 0.68;
        ctx.beginPath();
        ctx.moveTo(rx - 9 * scale, ry);
        ctx.lineTo(rx + 9 * scale, ry);
        ctx.stroke();
    }

    ctx.restore();

    // Stepping stones across the creek
    const stones = [
        [w * 0.24, h * 0.56],
        [w * 0.275, h * 0.575],
        [w * 0.31, h * 0.585],
    ] as const;
    for (const [sx, sy] of stones) {
        ctx.fillStyle = "#9d9480";
        ctx.beginPath();
        ctx.ellipse(sx + px * 0.7, sy + py * 0.7, 9 * scale, 4.5 * scale, -0.1, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();

    // Winding warm garden path from cottage toward center-left
    ctx.save();
    ctx.strokeStyle = "#b8966788";
    ctx.lineWidth = 22 * scale;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(layout.cottageX - 24 * scale, layout.cottageY + 26 * scale);
    ctx.quadraticCurveTo(w * 0.58 + px * 0.75, h * 0.54 + py * 0.7, w * 0.44 + px * 0.8, h * 0.60 + py * 0.75);
    ctx.bezierCurveTo(w * .37, h * .65, w * .82, h * .67, w * .65, h * .92);
    ctx.stroke();

    ctx.strokeStyle = "#d6b88566";
    ctx.lineWidth = 12 * scale;
    ctx.stroke();
    ctx.restore();
}

export interface Cloud {
    x: number;
    y: number;
    w: number;
    speed: number;
    depth: number;
    tint: string;
}

export function createIntroClouds(): Cloud[] {
    return Array.from({ length: 6 }, (_, i) => ({
        x: i * 220,
        y: 38 + (i % 3) * 28,
        w: 98 + (i % 3) * 34,
        speed: 0.010 + (i % 3) * 0.005,
        depth: 0.25 + (i % 2) * 0.18,
        tint: i % 2 === 0 ? "#faefd438" : "#f2dfc02a",
    }));
}

export function drawIntroLandscape(
    ctx: CanvasRenderingContext2D,
    layout: IntroLayout,
    clouds: readonly Cloud[],
) {
    drawSkyAndSun(ctx, layout, clouds);
    drawTerracedHills(ctx, layout);
    if (layout.mood.mistAlpha > 0.01) {
        const mist = ctx.createLinearGradient(0, layout.h * 0.32, 0, layout.h * 0.62);
        mist.addColorStop(0, "rgba(232, 240, 224, 0)");
        mist.addColorStop(0.5, `rgba(232, 240, 224, ${layout.mood.mistAlpha})`);
        mist.addColorStop(1, "rgba(232, 240, 224, 0)");
        ctx.fillStyle = mist;
        ctx.fillRect(0, layout.h * 0.32, layout.w, layout.h * 0.3);
    }
    drawCreekAndPath(ctx, layout);
    drawIntroForeground(ctx, layout);
}
