import type { RasterContext } from "../../client/render/sprite-pixels";

/** Capture the pixels from a production software raster without a browser canvas. */
export function createTestRasterContext(width: number, height: number) {
    let output: ImageData | undefined;
    const ctx = {
        canvas: { width, height },
        clearRect() { output = undefined; },
        createImageData(w: number, h: number) {
            return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4), colorSpace: "srgb" } as ImageData;
        },
        putImageData(image: ImageData) {
            output = image;
        },
        getImageData() {
            return output!;
        },
    } as unknown as RasterContext;
    return { ctx, readOutput: () => output };
}
