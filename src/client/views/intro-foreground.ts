import type { IntroLayout } from "./intro-scene";

function drawCottage(ctx: CanvasRenderingContext2D, layout: IntroLayout) {
    const { cottageX: cx, cottageY: cy, scale: s, t } = layout;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // Soft ground shadow
    ctx.fillStyle = "#162d2155";
    ctx.beginPath();
    ctx.ellipse(4, 30, 56, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone chimney + curling smoke
    ctx.fillStyle = "#7c7267";
    ctx.fillRect(18, -54, 12, 30);
    ctx.fillStyle = "#635b52";
    ctx.fillRect(26, -54, 5, 30);
    ctx.fillStyle = "#b39b80";
    ctx.fillRect(16, -56, 17, 4);

    for (let i = 0; i < 5; i++) {
        const age = (t * 0.00042 + i * 0.2) % 1;
        const sx = 24 + Math.sin(age * 6 + i) * 7 + age * 18;
        const sy = -60 - age * 52;
        ctx.fillStyle = `rgba(250, 238, 212, ${(1 - age) * 0.36})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5 + age * 9, 0, Math.PI * 2);
        ctx.fill();
    }

    // Cottage walls (storybook 2.5D front + sunlit side)
    ctx.fillStyle = "#e1bd89";
    ctx.fillRect(-42, -16, 58, 42);
    ctx.fillStyle = "#bd8f66";
    ctx.fillRect(16, -16, 26, 42);

    // Stone plinth foundation
    ctx.fillStyle = "#877e71";
    ctx.fillRect(-42, 18, 58, 8);
    ctx.fillStyle = "#6c655a";
    ctx.fillRect(16, 18, 26, 8);

    // Timber beams
    ctx.fillStyle = "#6f4b35";
    ctx.fillRect(-42, -16, 5, 42);
    ctx.fillRect(12, -16, 5, 42);
    ctx.fillRect(38, -16, 4, 42);

    // Warm arched door
    ctx.fillStyle = "#74503d";
    ctx.beginPath();
    ctx.roundRect(-29, 2, 15, 24, [7, 7, 0, 0]);
    ctx.fill();

    // Glowing lantern-lit windows
    const glowAlpha = 0.22 + 0.06 * Math.sin(t * 0.003);
    const winGlow = ctx.createRadialGradient(-4, 4, 2, -4, 4, 24);
    winGlow.addColorStop(0, `rgba(255, 224, 148, ${glowAlpha})`);
    winGlow.addColorStop(1, "rgba(255, 224, 148, 0)");
    ctx.fillStyle = winGlow;
    ctx.beginPath();
    ctx.arc(-4, 4, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#6f4b35";
    ctx.fillRect(-10, -2, 14, 13);
    ctx.fillStyle = "#ffe1a0";
    ctx.fillRect(-8, 0, 10, 9);
    ctx.fillStyle = "#ffe1a0";
    ctx.fillRect(24, 0, 9, 9);

    // Shingled terracotta roof with overhang
    ctx.fillStyle = "#b9684a";
    ctx.beginPath();
    ctx.moveTo(-50, -14);
    ctx.lineTo(-10, -48);
    ctx.lineTo(24, -48);
    ctx.lineTo(18, -14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#914b3c";
    ctx.beginPath();
    ctx.moveTo(24, -48);
    ctx.lineTo(48, -14);
    ctx.lineTo(18, -14);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#d58c68";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-10, -48);
    ctx.lineTo(24, -48);
    ctx.stroke();

    // Garden crop plots beside cottage
    for (let row = 0; row < 2; row++) {
        const px = -92 + row * 24;
        const py = 18 + row * 6;
        ctx.fillStyle = "#5c4332";
        ctx.beginPath();
        ctx.roundRect(px, py, 20, 10, 3);
        ctx.fill();
        const sway = Math.sin(t * 0.0022 + row) * 2;
        ctx.fillStyle = "#7cb368";
        ctx.beginPath();
        ctx.arc(px + 6 + sway * 0.4, py + 2, 4.5, 0, Math.PI * 2);
        ctx.arc(px + 14 + sway * 0.4, py + 3, 4, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number, phase: number) {
    const sway = Math.sin(t * 0.0014 + phase) * 2.5 * s;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    ctx.fillStyle = "#162d2148";
    ctx.beginPath();
    ctx.ellipse(0, 12, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#6b4a36";
    ctx.fillRect(-4, -18, 8, 30);

    // Layered storybook foliage puffs
    ctx.fillStyle = "#2d593e";
    ctx.beginPath();
    ctx.arc(sway * 0.6, -28, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#487c4f";
    ctx.beginPath();
    ctx.arc(-10 + sway * 0.8, -32, 16, 0, Math.PI * 2);
    ctx.arc(11 + sway * 0.8, -30, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#79a864";
    ctx.beginPath();
    ctx.arc(-2 + sway, -38, 13, 0, Math.PI * 2);
    ctx.fill();

    // Golden orchard blossoms / fruit
    ctx.fillStyle = "#f7dc92";
    ctx.beginPath();
    ctx.arc(-9 + sway, -34, 2.2, 0, Math.PI * 2);
    ctx.arc(7 + sway, -28, 2.2, 0, Math.PI * 2);
    ctx.arc(1 + sway, -41, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawLanternPost(ctx: CanvasRenderingContext2D, layout: IntroLayout) {
    const { lanternX: lx, lanternY: ly, scale: s, t } = layout;
    const flicker = 0.88 + 0.12 * Math.sin(t * 0.005) + 0.06 * Math.cos(t * 0.011);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(s, s);

    // Post + arm
    ctx.fillStyle = "#5c402e";
    ctx.fillRect(-2.5, -36, 5, 44);
    ctx.fillRect(-2.5, -36, 15, 3.5);

    // Warm radial lantern halo
    const haloRadius = 46 * flicker * layout.mood.lanternGlow;
    const halo = ctx.createRadialGradient(11, -26, 2, 11, -26, haloRadius);
    halo.addColorStop(0, "rgba(255, 236, 168, 0.85)");
    halo.addColorStop(0.35, "rgba(245, 198, 102, 0.34)");
    halo.addColorStop(1, "rgba(245, 198, 102, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(11, -26, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    // Lantern housing
    ctx.fillStyle = "#3a2a20";
    ctx.fillRect(7, -32, 8, 10);
    ctx.fillStyle = "#ffebb0";
    ctx.fillRect(8.5, -30, 5, 6);

    ctx.restore();
}

function drawForegroundMeadow(ctx: CanvasRenderingContext2D, layout: IntroLayout) {
    const { w, h, px, py, t } = layout;
    ctx.fillStyle = "#14291f";
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 28; x += 28) {
        ctx.lineTo(x, h * 0.86 + Math.sin(x * 0.012) * 8 + py);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Swaying grass blades & tiny wildflowers
    ctx.lineWidth = 1.6;
    for (let g = 0; g < 44; g++) {
        const gx = ((g * 29) % w) + px * 1.1;
        const gy = h * 0.91 + (g % 4) * 7 + py;
        const sway = Math.sin(t * 0.0021 + g * 0.7) * 5;
        ctx.strokeStyle = g % 3 === 0 ? "#9ec07c77" : "#6c965c66";
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + sway * 0.5, gy - 10, gx + sway, gy - 18);
        ctx.stroke();

        if (g % 5 === 0) {
            ctx.fillStyle = g % 10 === 0 ? "#f7e097cc" : "#e9b59acc";
            ctx.beginPath();
            ctx.arc(gx + sway, gy - 19, 2.1, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** Sunlit garden rows get larger toward the camera. */
function garden(ctx: CanvasRenderingContext2D, { w, h, px, py, t, scale }: IntroLayout) {
    ctx.save();
    ctx.translate(.84 * w + px, .58 * h + py);
    ctx.transform(Math.min(scale, w / 820), -.07 * scale, .42 * scale, scale, 0, 0);
    for (let row = 0; row < 3; row++) {
        const y = row * 24;
        ctx.fillStyle = "#1a322aa1";
        ctx.fillRect(-68, y + 5, 151, 15);
        ctx.fillStyle = "#78503b";
        ctx.fillRect(-70, y, 150, 16);
        ctx.fillStyle = "#a7794f";
        ctx.fillRect(-70, y, 150, 3);
        for (let i = 0; i < 7; i++) {
            const x = i * 21 - 58;
            const lean = 2 * Math.sin(t * .0018 + i + row);
            for (const side of [-1, 1]) {
                ctx.fillStyle = side < 0 ? "#83a65c" : "#b2cb72";
                ctx.beginPath();
                ctx.ellipse(x + side * 4 + lean, y + 3, 4, 9, side * .65, 0, 2 * Math.PI);
                ctx.fill();
            }
            ctx.fillStyle = row === 0 ? "#ffcc67" : row === 1 ? "#cc6d43" : "#f1b895";
            ctx.beginPath();
            ctx.arc(x, y + 8, 4 + row, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

/** Paint the cottage, orchard, lantern, and meadow over the intro landscape. */
export function drawIntroForeground(ctx: CanvasRenderingContext2D, layout: IntroLayout) {
    drawTree(ctx, layout.w * 0.09 + layout.px * 0.65, layout.h * 0.45 + layout.py * 0.6, layout.scale * 1.05, layout.t, 0.4);
    drawTree(ctx, layout.w * 0.91 + layout.px * 0.7, layout.h * 0.47 + layout.py * 0.65, layout.scale * 0.95, layout.t, 2.1);
    drawCottage(ctx, layout);
    garden(ctx, layout);
    for (const [x, y, size] of [[.06, .69, 1.65], [.15, .76, 1.35], [.96, .8, 1.9]] as const) {
        drawTree(ctx, layout.w * x + layout.px, layout.h * y + layout.py, layout.scale * size, layout.t, x * 12);
    }
    drawLanternPost(ctx, layout);
    drawForegroundMeadow(ctx, layout);
}
