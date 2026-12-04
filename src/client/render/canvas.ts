/**
 * A main-thread canvas of the given size with its 2D context. Sprite caches, map pictures, and
 * baked layers share this; workers create their own `OffscreenCanvas`.
 */
export function drawingCanvas(width: number, height: number, settings?: CanvasRenderingContext2DSettings) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", settings);
    if (!context) throw new Error("2D canvas rendering is unavailable.");
    return { canvas, context };
}
