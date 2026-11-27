import { createIntroActors, drawIntroActors } from "./intro-actors";
import { createIntroClouds, createIntroLayout, drawIntroLandscape } from "./intro-scene";
import { INTRO_SHOTS, lerpMood, mountIntroStory } from "./intro-story";

function easeInOut(t: number) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Mounts the animated storybook short-film diorama behind the welcome card. */
export function mountIntroScene(canvas: HTMLCanvasElement, host: HTMLElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return () => {};
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const clouds = createIntroClouds();
    const actors = createIntroActors();
    const story = mountIntroStory(host, motion.matches);
    let currentMood = { ...INTRO_SHOTS[0]!.mood };

    let targetX = 0;
    let targetY = 0;
    let pointerX = 0;
    let pointerY = 0;
    let width = canvas.width;
    let height = canvas.height;
    let dpr = 1;
    let active = true;
    let rafId = 0;
    const mountedAt = performance.now();

    function syncSize() {
        const rect = host.getBoundingClientRect();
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
        const rect = host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const onPointerLeave = () => {
        targetX = 0;
        targetY = 0;
    };

    const onPointerDown = (event: PointerEvent) => {
        if (motion.matches) return;
        if ((event.target as HTMLElement | null)?.closest("button, a")) return;
        const rect = host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        actors.ripples.push({
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            born: performance.now(),
        });
        actors.mossHopBoostUntil = performance.now() + 1400;
    };

    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerleave", onPointerLeave);
    host.addEventListener("pointerdown", onPointerDown);

    const observer = typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => syncSize())
        : null;
    observer?.observe(host);
    syncSize();

    function draw(now: number) {
        if (!active || !ctx) return;
        if (host.closest("[hidden]")) {
            rafId = requestAnimationFrame(draw);
            return;
        }
        syncSize();

        const activeShot = story.currentShot();
        const targetMood = story.isCinema() ? activeShot.mood : INTRO_SHOTS[3]!.mood;

        if (motion.matches) {
            pointerX = 0;
            pointerY = 0;
            currentMood = { ...targetMood };
        } else {
            pointerX += (targetX - pointerX) * 0.08;
            pointerY += (targetY - pointerY) * 0.08;
            currentMood = lerpMood(currentMood, targetMood, 0.055);
        }

        const t = motion.matches ? 0 : now;
        const px = motion.matches ? 0 : pointerX * 16;
        const py = motion.matches ? 0 : pointerY * 7;
        const progress = story.shotProgress(now);
        const eased = easeInOut(progress);

        ctx.save();
        ctx.scale(dpr, dpr);

        if (story.isCinema() && !motion.matches) {
            const camX = activeShot.from.x + (activeShot.to.x - activeShot.from.x) * eased;
            const camY = activeShot.from.y + (activeShot.to.y - activeShot.from.y) * eased;
            const zoom = activeShot.from.zoom + (activeShot.to.zoom - activeShot.from.zoom) * eased;
            ctx.translate(width * 0.5, height * 0.5);
            ctx.scale(zoom, zoom);
            ctx.translate(-width * camX, -height * camY);
        }

        const layout = createIntroLayout(width, height, px, py, t, currentMood);
        drawIntroLandscape(ctx, layout, clouds);
        drawIntroActors(ctx, layout, actors, now, activeShot.focus, progress);

        // Soft cross-fade at the start of each animated shot
        if (story.isCinema() && !motion.matches && progress < 0.12) {
            const fade = 1 - progress / 0.12;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = `rgba(18, 36, 29, ${fade * 0.42})`;
            ctx.fillRect(0, 0, width, height);
        }

        // Soft opening dawn settle over the first 800ms
        const introAge = motion.matches ? 1 : Math.min(1, (now - mountedAt) / 800);
        if (introAge < 1) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = `rgba(22, 43, 35, ${(1 - introAge) * 0.5})`;
            ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();

        rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => {
        active = false;
        cancelAnimationFrame(rafId);
        observer?.disconnect();
        story.destroy();
        // The welcome film is never shown again in this session; release its canvas backing store.
        canvas.width = canvas.height = 0;
        host.removeEventListener("pointermove", onPointerMove);
        host.removeEventListener("pointerleave", onPointerLeave);
        host.removeEventListener("pointerdown", onPointerDown);
    };
}
