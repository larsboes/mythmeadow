import { atlasCell, type SpriteAtlas } from "./gpu-atlas";
import { HEIGHT, WIDTH, type Draw, type SceneState } from "./projection";
import { drawingCanvas } from "../canvas";

export function createForegroundStaging() {
    const staging = new Map<number, CanvasRenderingContext2D>();
    const retained = new WeakMap<object, { version: number; canvas: HTMLCanvasElement }>();

    function surface(size: number) {
        // WebGL reads the staging pixels on upload. Keep these small surfaces in CPU memory
        // to avoid a synchronous readback from an accelerated Canvas 2D surface.
        return drawingCanvas(size, size, { willReadFrequently: true }).context;
    }

    return (atlas: SpriteAtlas, state: SceneState, drawables: readonly Draw[],
        cameraX: number, cameraY: number, zoom: number) => {
        const originalContext = state.context;
        const originalZone = state.zone;
        const originalLocal = state.localProjection;
        const halfWidth = WIDTH / (2 * zoom);
        const halfHeight = HEIGHT / (2 * zoom);
        try {
            for (const drawable of drawables) {
                if (drawable.atlasPaint) {
                    drawable.atlasPaint(atlas);
                    continue;
                }
                const [ax, ay] = drawable.anchor;
                const cache = drawable.atlasCache;
                const size = drawable.rasterSize ?? (cache ? atlasCell : 128);
                const x = Math.floor(ax) - size / 2;
                const y = Math.floor(ay) - (size - (drawable.rasterSize ? 12 : 28));
                // Leave room for transformed character poses and strokes at the viewport edge.
                const margin = 24;
                if (x + size < cameraX - halfWidth - margin || x > cameraX + halfWidth + margin ||
                    y + size < cameraY - halfHeight - margin || y > cameraY + halfHeight + margin) continue;
                const quad = [x, y, size, 0, 0, size] as const;
                const version = cache?.revision?.() ?? 0;
                let context: CanvasRenderingContext2D;
                if (cache) {
                    const previous = retained.get(cache.key);
                    if (previous?.version === version) {
                        atlas.add(previous.canvas, quad);
                        continue;
                    }
                    context = surface(size);
                    retained.set(cache.key, { canvas: context.canvas, version });
                } else {
                    context = staging.get(size) ?? surface(size);
                    staging.set(size, context);
                }

                state.context = context;
                context.resetTransform();
                context.clearRect(0, 0, size, size);
                context.save();
                context.translate(-x, -y);
                if (drawable.sprites) {
                    state.atlasImage = (image, left, top, width, height, alpha, rows) => {
                        const { a, b, c, d, e, f } = context.getTransform();
                        atlas.add(image, [a * left + c * top + e + x, b * left + d * top + f + y,
                            a * width, b * width, c * height, d * height], alpha * context.globalAlpha, true, rows);
                    };
                    // Sprite actors explicitly flush only the Canvas effects they actually draw.
                    state.atlasPrimitives = () => {
                        atlas.add(context.canvas, quad, 1, false);
                        context.save();
                        context.resetTransform();
                        context.clearRect(0, 0, size, size);
                        context.restore();
                    };
                }
                try {
                    drawable.paint();
                } finally {
                    context.restore();
                    state.atlasImage = undefined;
                    state.atlasPrimitives = undefined;
                }
                if (!drawable.sprites) atlas.add(context.canvas, quad, 1, Boolean(cache));
            }
        } finally {
            state.context = originalContext;
            state.zone = originalZone;
            state.localProjection = originalLocal;
            state.atlasImage = undefined;
            state.atlasPrimitives = undefined;
        }
    };
}
