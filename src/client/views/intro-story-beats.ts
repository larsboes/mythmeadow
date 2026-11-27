import type { IntroLayout } from "./intro-scene";
import type { StoryFocus } from "./intro-story";

/** The hand-drawn accent for each intro shot (the gliding Starowl, and so on), keyed by `focus`. */
export function drawStoryBeatVisuals(
    ctx: CanvasRenderingContext2D,
    layout: IntroLayout,
    focus: StoryFocus,
    beatProgress: number,
) {
    const { w, h, px, py, t, scale } = layout;

    // Shot 1: Sky — Starowl gliding gracefully across the dawn sky
    if (focus === "sky") {
        const glideX = w * (0.28 + beatProgress * 0.42) + px * 0.4;
        const glideY = h * (0.26 - Math.sin(beatProgress * Math.PI) * 0.06) + py * 0.3;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 244, 206, 0.35)";
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.moveTo(glideX - 28 * scale, glideY + 6 * scale);
        ctx.quadraticCurveTo(glideX - 10 * scale, glideY + 2 * scale, glideX, glideY);
        ctx.stroke();
        ctx.restore();
    }

    // Shot 2: Spring — glowing water-drop ripples by the creek
    if (focus === "spring") {
        for (let i = 0; i < 3; i++) {
            const phase = (t * 0.0009 + i * 0.33) % 1;
            ctx.strokeStyle = `rgba(198, 244, 224, ${(1 - phase) * 0.65})`;
            ctx.lineWidth = 1.8 * scale;
            ctx.beginPath();
            ctx.ellipse(
                layout.creekX + 14 * scale,
                layout.creekY + 8 * scale,
                (14 + phase * 36) * scale,
                (6 + phase * 14) * scale,
                0, 0, Math.PI * 2,
            );
            ctx.stroke();
        }
    }

    // Beat 2: Tracks — wet footprints appearing sequentially toward a glowing golden crop
    if (focus === "tracks") {
        const steps = 5;
        const shown = Math.max(1, Math.min(steps, Math.floor(beatProgress * (steps + 1.5))));
        for (let i = 0; i < shown; i++) {
            const p = i / (steps - 1);
            const fx = w * (0.43 + p * 0.14) + px * 0.75;
            const fy = h * (0.58 - p * 0.05) + py * 0.72 + (i % 2 === 0 ? -3 : 3) * scale;
            const fade = i === shown - 1 ? 0.9 : 0.65;
            ctx.fillStyle = `rgba(176, 236, 212, ${fade})`;
            ctx.beginPath();
            ctx.ellipse(fx, fy, 4 * scale, 2.4 * scale, -0.25, 0, Math.PI * 2);
            ctx.fill();
        }
        // Glowing golden harvest sprout beside the cottage
        const gx = layout.cottageX - 68 * scale;
        const gy = layout.cottageY + 22 * scale;
        const glow = 0.45 + 0.35 * Math.sin(t * 0.004);
        const halo = ctx.createRadialGradient(gx, gy, 2, gx, gy, 24 * scale);
        halo.addColorStop(0, `rgba(255, 228, 128, ${glow})`);
        halo.addColorStop(1, "rgba(255, 228, 128, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(gx, gy, 24 * scale, 0, Math.PI * 2);
        ctx.fill();
    }

    // Shot 3: Small Neighbors — warm golden ribbon trail behind Glowmoth
    if (focus === "tracks") {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 226, 138, 0.42)";
        ctx.lineWidth = 2.4 * scale;
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
            const bt = t - i * 45;
            const mx = layout.lanternX + 12 * scale + Math.sin(bt * 0.0022) * 18 * scale;
            const my = layout.lanternY - 28 * scale + Math.sin(bt * 0.0044) * 6 * scale - Math.cos(bt * 0.0032) * 4 * scale;
            if (i === 0) ctx.moveTo(mx, my);
            else ctx.lineTo(mx, my);
        }
        ctx.stroke();
        ctx.restore();
    }

    // Beat 4: Iona's Welcome — Iona standing outside the cottage porch gently waving
    if (focus === "cottage") {
        const ix = layout.cottageX - 24 * scale;
        const iy = layout.cottageY + 26 * scale;
        const wave = Math.sin(t * 0.005) * 0.35;
        ctx.save();
        ctx.translate(ix, iy);
        ctx.scale(scale, scale);

        // Warm welcome aura
        const aura = ctx.createRadialGradient(0, -14, 2, 0, -14, 28);
        aura.addColorStop(0, "rgba(255, 232, 160, 0.36)");
        aura.addColorStop(1, "rgba(255, 232, 160, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -14, 28, 0, Math.PI * 2);
        ctx.fill();

        // Sage cloak & warm scarf
        ctx.fillStyle = "#3f6f58";
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(-4, -18);
        ctx.lineTo(4, -18);
        ctx.lineTo(7, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#e6b86a";
        ctx.fillRect(-4.5, -18, 9, 3.5);

        // Head
        ctx.fillStyle = "#f2d2b0";
        ctx.beginPath();
        ctx.arc(0, -23, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#6c4835";
        ctx.beginPath();
        ctx.arc(0, -24.5, 4.7, Math.PI, Math.PI * 2);
        ctx.fill();

        // Waving arm
        ctx.strokeStyle = "#3f6f58";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-4, -15);
        ctx.lineTo(-10, -20 + wave * 8);
        ctx.stroke();

        ctx.restore();
    }
}
