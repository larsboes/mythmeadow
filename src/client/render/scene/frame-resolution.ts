import { HEIGHT, WIDTH, type SceneState } from "./projection";

/** Keep the Canvas 2D backing resolution within viewport and frame-time budgets. */
export function createFrameResolution(canvas: HTMLCanvasElement, state: SceneState) {
    let slowFrames = 0;
    let fastFrames = 0;
    let renderScale = 1;
    let viewportScale = 1;

    new ResizeObserver(([entry]) => {
        const width = entry?.contentRect.width ?? 0;
        if (!width) return;
        // Scale up to 2x on HiDPI displays for sharp characters and text, while keeping fillrate bounded.
        const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        const scale = Math.min(dpr, Math.max(.6, Math.ceil(width * dpr / (WIDTH / 10)) / 10));
        if (viewportScale !== scale) {
            viewportScale = scale;
            state.invalidate();
        }
    }).observe(canvas);

    return (elapsed: number) => {
        // Lower effects and backing resolution under load, not the rate of gameplay motion.
        if (!state.retroMode && state.ownSlot !== undefined && elapsed < 250) {
            if (elapsed > 25) {
                slowFrames++;
                fastFrames = 0;
            } else {
                slowFrames = Math.max(0, slowFrames - 1);
                fastFrames++;
            }
            if (slowFrames >= 12) state.reducedEffects = true;
            else if (fastFrames >= 180) state.reducedEffects = false;
        }
        const scale = state.retroMode ? 1 : Math.min(viewportScale, state.reducedEffects ? Math.min(1, viewportScale * .75) : viewportScale);
        if (renderScale === scale) return;
        canvas.width = WIDTH * scale;
        canvas.height = HEIGHT * scale;
        state.context.setTransform(scale, 0, 0, scale, 0, 0);
        state.context.imageSmoothingEnabled = true;
        // "high" resamples every scaled sprite and terrain blit with a cubic filter. On a 2x backing it dropped
        // about 15% of frames on an M4 Pro GPU while "medium" held 60 fps (`bun run bench:first-play --dpr 2`, 2026-12-03).
        state.context.imageSmoothingQuality = "medium";
        renderScale = scale;
        state.dirty = true;
    };
}
