import { motion } from "../motion";
import { createIntroActors, drawIntroActors, drawRipples } from "./intro-actors";
import { createIntroClouds, createIntroLayout, drawIntroLandscape } from "./intro-scene";
import { INTRO_SHOTS, lerpMood, mountIntroStory } from "./intro-story";

function easeInOut(t: number) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Mounts the animated storybook short-film diorama behind the welcome card. */
export function mountIntroScene(canvas: HTMLCanvasElement, host: HTMLElement, autoplay: boolean) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return () => {};
    const clouds = createIntroClouds();
    const actors = createIntroActors();
    let rafId = 0;
    function redraw() {
        if (!rafId) rafId = requestAnimationFrame(draw);
    }
    const story = mountIntroStory(host, autoplay, redraw);
    let currentMood = { ...INTRO_SHOTS[0]!.mood };

    let targetX = 0;
    let targetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let width = canvas.width;
    let height = canvas.height;
    let dpr = 1;
    let active = true;

    function syncSize() {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(320, Math.round(rect.width));
        height = Math.max(240, Math.round(rect.height));
        const backingW = Math.round(width * dpr);
        const backingH = Math.round(height * dpr);
        if (canvas.width !== backingW || canvas.height !== backingH) {
            canvas.width = backingW;
            canvas.height = backingH;
        }
    }

    const onPointerMove = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        if (event.clientY > rect.bottom) return;
        if (!rect.width || !rect.height) return;
        targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const onPointerLeave = () => {
        targetX = 0;
        targetY = 0;
    };

    const onPointerDown = (event: PointerEvent) => {
        if (!story.running()) return;
        if ((event.target as HTMLElement | null)?.closest("button, a")) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height || event.clientY > rect.bottom) return;
        actors.ripples.push({
            x: (event.clientX - rect.left) * width / rect.width,
            y: (event.clientY - rect.top) * height / rect.height,
            born: story.age,
        });
        actors.mossHopBoostUntil = story.age + 1400;
    };

    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);
    host.addEventListener("pointerdown", onPointerDown);

    const observer = typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(redraw)
        : null;
    observer?.observe(canvas);
    syncSize();

    function draw(now: number) {
        if (!active || !ctx) return;
        rafId = 0;
        if (host.closest("[hidden]")) return;
        syncSize();
        const { cinema, shot: activeShot, age, progress } = story.frame(now);
        const targetMood = activeShot.mood;

        if (!story.running()) {
            pointerX = 0;
            pointerY = 0;
            currentMood = { ...targetMood };
        } else {
            pointerX += (targetX - pointerX) * 0.08;
            pointerY += (targetY - pointerY) * 0.08;
            currentMood = lerpMood(currentMood, targetMood, 0.055);
        }

        const t = motion.matches ? 0 : age;
        const px = motion.matches ? 0 : pointerX * 16;
        const py = motion.matches ? 0 : pointerY * 7;
        const eased = easeInOut(progress);

        ctx.save();
        ctx.scale(dpr, dpr);

        if (cinema) {
            const camX = activeShot.from.x + (activeShot.to.x - activeShot.from.x) * eased;
            const camY = activeShot.from.y + (activeShot.to.y - activeShot.from.y) * eased;
            const zoom = activeShot.from.zoom + (activeShot.to.zoom - activeShot.from.zoom) * eased;
            ctx.translate(width * 0.5, height * 0.5);
            ctx.scale(zoom, zoom);
            // Keep the entire viewport over painted terrain, even during the pullback.
            const edge = .5 / zoom;
            const crop = (v: number) => Math.max(edge, Math.min(1 - edge, v));
            ctx.translate(-width * crop(camX), -height * crop(camY));
        }

        const layout = createIntroLayout(width, height, px, py, t, currentMood);
        drawIntroLandscape(ctx, layout, clouds);
        drawIntroActors(ctx, layout, actors, activeShot.focus, progress);
        if (!cinema || motion.matches) actors.ripples.length = 0;
        if (actors.ripples.length) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawRipples(ctx, actors, age);
        }

        // Soft cross-fade at the start of each animated shot
        if (cinema && story.running() && progress < 0.12) {
            const fade = 1 - progress / 0.12;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = `rgba(18, 36, 29, ${fade * 0.42})`;
            ctx.fillRect(0, 0, width, height);
        }

        // Soft opening dawn settle over the first 800ms
        const introAge = story.running() ? Math.min(1, age / 800) : 1;
        if (introAge < 1) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = `rgba(22, 43, 35, ${(1 - introAge) * 0.5})`;
            ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();

        if (story.running()) redraw();
    }

    return () => {
        active = false;
        cancelAnimationFrame(rafId);
        observer?.disconnect();
        story.destroy();
        // Release the backing store while the guide is closed.
        canvas.width = canvas.height = 0;
        host.removeEventListener("pointermove", onPointerMove);
        host.removeEventListener("pointerleave", onPointerLeave);
        host.removeEventListener("pointerdown", onPointerDown);
    };
}
