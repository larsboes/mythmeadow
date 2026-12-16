import { species } from "../../domain/species";
import { creatureSprite, drawCreature, wildSprite } from "../render/creature-view";
import type { IntroLayout } from "./intro-scene";
import type { StoryFocus } from "./intro-story";
import { drawStoryBeatVisuals } from "./intro-story-beats";

interface Firefly {
    x: number;
    y: number;
    phase: number;
    size: number;
}

interface Petal {
    x: number;
    y: number;
    speedX: number;
    speedY: number;
    phase: number;
    size: number;
}

export interface SparkleRipple {
    x: number;
    y: number;
    born: number;
}

const filmForm = (key: string) => wildSprite(species.findIndex((entry) => entry.key === key));
const filmCast = {
    dewfin: filmForm("dewfin"), mosskip: filmForm("mosskip"),
    glowmoth: filmForm("glowmoth"), starowl: filmForm("starowl"),
};

export interface IntroActorsState {
    fireflies: Firefly[];
    petals: Petal[];
    ripples: SparkleRipple[];
    mossHopBoostUntil: number;
    spritesReady: boolean;
}

function prepareFilmCast() {
    try {
        for (const form of Object.values(filmCast)) creatureSprite(form);
        return true;
    } catch {
        return false;
    }
}

export function createIntroActors(): IntroActorsState {
    return {
        fireflies: Array.from({ length: 24 }, (_, i) => ({
            x: (i * 137) % 1040,
            y: 50 + ((i * 89) % 240),
            phase: i * 1.15,
            size: 1.6 + (i % 3) * 0.75,
        })),
        petals: Array.from({ length: 14 }, (_, i) => ({
            x: (i * 193) % 1040,
            y: (i * 73) % 420,
            speedX: 0.018 + (i % 3) * 0.008,
            speedY: 0.014 + (i % 4) * 0.005,
            phase: i * 0.9,
            size: 2.2 + (i % 2) * 1.1,
        })),
        ripples: [],
        mossHopBoostUntil: 0,
        spritesReady: prepareFilmCast(),
    };
}

function drawShadowedCreature(
    ctx: CanvasRenderingContext2D,
    spritesReady: boolean,
    form: number,
    x: number,
    y: number,
    lift: number,
    scale: number,
    flip = false,
) {
    // Ground shadow shrinks smoothly as the creature hops/flutters higher
    const shadowScale = Math.max(0.45, 1 - lift / 40);
    ctx.fillStyle = "rgba(14, 30, 22, 0.34)";
    ctx.beginPath();
    ctx.ellipse(x, y + 2 * scale, 14 * scale * shadowScale, 4.5 * scale * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!spritesReady) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip ? -scale : scale, scale);
    drawCreature(ctx, form, 0, 0, lift / Math.max(0.4, scale));
    ctx.restore();
}

export function drawIntroActors(
    ctx: CanvasRenderingContext2D,
    layout: IntroLayout,
    state: IntroActorsState,
    focus: StoryFocus,
    beatProgress: number,
) {
    const { w, h, px, py, t, scale } = layout;
    const s = scale * 0.78;

    drawStoryBeatVisuals(ctx, layout, focus, beatProgress);

    // Dewfin bobbing beside the creek stepping stones + water rings
    const dewX = layout.creekX + 18 * scale;
    const dewY = layout.creekY + 8 * scale;
    const dewBob = Math.sin(t * 0.0028) * 3.5 * scale;
    const ringPhase = (t * 0.0008) % 1;
    ctx.strokeStyle = `rgba(218, 246, 232, ${(1 - ringPhase) * 0.45})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(dewX, dewY + 2 * scale, (10 + ringPhase * 18) * scale, (4 + ringPhase * 7) * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawShadowedCreature(ctx, state.spritesReady, filmCast.dewfin, dewX, dewY, Math.max(0, dewBob), s * 0.92);

    // Mosskip hopping cheerfully along the garden path
    const pathProgress = 0.5 + 0.5 * Math.sin(t * 0.00055);
    const mossX = w * (0.52 + pathProgress * 0.14) + px * 0.75;
    const mossY = h * (0.58 - pathProgress * 0.06) + py * 0.72;
    const boosted = t < state.mossHopBoostUntil;
    const hopFreq = boosted ? 0.009 : 0.0038;
    const hopAmp = boosted ? 18 : 9;
    const mossLift = Math.abs(Math.sin(t * hopFreq)) * hopAmp * scale;
    const facingRight = Math.cos(t * 0.00055) >= 0;
    drawShadowedCreature(ctx, state.spritesReady, filmCast.mosskip, mossX, mossY, mossLift, s, !facingRight);

    // Glowmoth fluttering in a gentle figure-8 around the lantern post
    const mothX = layout.lanternX + 12 * scale + Math.sin(t * 0.0022) * 18 * scale;
    const mothY = layout.lanternY - 12 * scale + Math.sin(t * 0.0044) * 6 * scale;
    const mothLift = 16 * scale + Math.cos(t * 0.0032) * 4 * scale;
    drawShadowedCreature(ctx, state.spritesReady, filmCast.glowmoth, mothX, mothY, mothLift, s * 0.85, Math.cos(t * 0.0022) < 0);

    // Starowl perched / gently bobbing on the left orchard crest
    const owlX = w * 0.11 + px * 0.65;
    const owlY = h * 0.44 + py * 0.6;
    const owlBob = Math.sin(t * 0.0018 + 1.2) * 2.5 * scale;
    drawShadowedCreature(ctx, state.spritesReady, filmCast.starowl, owlX, owlY, 4 * scale + owlBob, s * 0.82);

    // Drifting blossom petals
    for (const petal of state.petals) {
        const dx = (petal.x * (w / 1040) + t * petal.speedX + Math.sin(t * 0.0015 + petal.phase) * 18 + px * 0.85 + w) % w;
        const dy = (petal.y * (h / 480) + t * petal.speedY + py * 0.6) % (h * 0.88);
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(t * 0.002 + petal.phase);
        ctx.fillStyle = "rgba(255, 232, 206, 0.55)";
        ctx.beginPath();
        ctx.ellipse(0, 0, petal.size * 1.4, petal.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // Warm pulsing fireflies
    for (const fly of state.fireflies) {
        const fx = (fly.x * (w / 1040) + Math.sin(t * 0.0009 + fly.phase) * 24 + px * 0.95 + w) % w;
        const fy = fly.y * (h / 480) + Math.cos(t * 0.0012 + fly.phase) * 14 + py * 0.9;
        const pulse = 0.42 + 0.58 * Math.sin(t * 0.0032 + fly.phase);
        const alpha = Math.min(1, pulse * 0.82 * layout.mood.fireflyBoost);
        ctx.fillStyle = `rgba(255, 234, 148, ${alpha})`;
        ctx.beginPath();
        ctx.arc(fx, fy, fly.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

/** Draw tap feedback in viewport space, outside the moving camera. */
export function drawRipples(ctx: CanvasRenderingContext2D, state: IntroActorsState, now: number) {
    state.ripples = state.ripples.filter((ripple) => now - ripple.born < 950);
    for (const ripple of state.ripples) {
        const age = (now - ripple.born) / 950;
        const radius = 8 + age * 44;
        ctx.strokeStyle = `rgba(255, 232, 152, ${(1 - age) * 0.65})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI * 2 * i) / 6 + age * 0.8;
            const sx = ripple.x + Math.cos(angle) * (radius * 0.72);
            const sy = ripple.y + Math.sin(angle) * (radius * 0.72);
            ctx.fillStyle = `rgba(255, 245, 200, ${(1 - age) * 0.85})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 2 * (1 - age * 0.5), 0, Math.PI * 2);
            ctx.fill();
        }
    }
}
