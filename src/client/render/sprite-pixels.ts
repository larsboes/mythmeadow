/** A 2D context on either thread: sprite bakes run on the main thread and in workers. */
export type RasterContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Vertical source range in bitmap pixels; omitted for a whole-sprite draw. */
export type SpriteRows = readonly [from: number, to: number];

// Both filters read an unmodified copy. They run sequentially on each thread.
let scratch = new Uint8ClampedArray(0);
function copyPixels(data: Uint8ClampedArray) {
    if (scratch.length < data.length) scratch = new Uint8ClampedArray(data.length);
    scratch.set(data);
    return scratch;
}

/** Restore fine contrast after downsampling. Do not mix transparent pixels into the silhouette. */
export function sharpenPixels(data: Uint8ClampedArray, width: number, height: number) {
    const copy = copyPixels(data);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const idx = (y * width + x) * 4;
            if (Math.min(copy[idx + 3]!, copy[idx - 1]!, copy[idx + 7]!,
                copy[idx - width * 4 + 3]!, copy[idx + width * 4 + 3]!) < 240) continue;
            for (let c = 0; c < 3; c++) {
                const center = copy[idx + c]!;
                const blur = (copy[idx - 4 + c]! + copy[idx + 4 + c]! +
                    copy[idx - width * 4 + c]! + copy[idx + width * 4 + c]!) * .25;
                data[idx + c] = Math.max(0, Math.min(255, center + (center - blur) * .35));
            }
        }
    }
}

/** Ink transparent pixels that touch an opaque neighbor, giving a sprite a one-pixel outline. */
export function outlinePixels(data: Uint8ClampedArray, width: number, height: number,
    ink: readonly [number, number, number], alpha: number,
) {
    const outlineScratch = copyPixels(data);
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const idx = (y * width + x) * 4;
            if (outlineScratch[idx + 3]! > 24) continue;
            const neighbor =
                outlineScratch[idx - 4 + 3]! > 140 ||
                outlineScratch[idx + 4 + 3]! > 140 ||
                outlineScratch[idx - width * 4 + 3]! > 140 ||
                outlineScratch[idx + width * 4 + 3]! > 140;
            if (!neighbor) continue;
            data[idx] = ink[0];
            data[idx + 1] = ink[1];
            data[idx + 2] = ink[2];
            data[idx + 3] = alpha;
        }
    }
}

/** Average `ss`×`ss` blocks of a supersampled RGBA buffer into `target`, weighting color by alpha. */
export function downsampleBox(source: Uint8ClampedArray, width: number, height: number, ss: number, target: Uint8ClampedArray) {
    const rw = width * ss;
    const invSamples = 1 / (ss * ss);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let r = 0, g = 0, b = 0, a = 0;
            for (let sy = 0; sy < ss; sy++) {
                const row = ((y * ss + sy) * rw + x * ss) * 4;
                for (let sx = 0; sx < ss; sx++) {
                    const idx = row + sx * 4;
                    const alpha = source[idx + 3]!;
                    if (!alpha) continue;
                    const weight = alpha / 255;
                    r += source[idx]! * weight;
                    g += source[idx + 1]! * weight;
                    b += source[idx + 2]! * weight;
                    a += alpha;
                }
            }
            const out = (y * width + x) * 4;
            if (!a) {
                target[out + 3] = 0;
                continue;
            }
            const avgAlpha = a * invSamples;
            const unpremultiply = 255 / a;
            target[out] = Math.round(r * unpremultiply);
            target[out + 1] = Math.round(g * unpremultiply);
            target[out + 2] = Math.round(b * unpremultiply);
            target[out + 3] = Math.round(avgAlpha);
        }
    }
}
