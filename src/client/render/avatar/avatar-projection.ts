import { downsampleBox, outlinePixels, sharpenPixels, type RasterContext } from "../sprite-pixels";
import type { AvatarFace } from "./avatar-raster";
import type { Vec3 } from "../mesh";
import { drawingCanvas } from "../canvas";

import type { Wardrobe } from "../../../domain/characters";
import { faceTexture } from "./avatar-face";
import { bottomSource, faceSource, signatures, type SignatureName } from "./avatar-signatures";

/** The look's UV detail image, which shades its vertex paint. */
export async function avatarTextureUrl(name: SignatureName) {
    return (await signatures[name].load()).detailUrl;
}

const loading = new Map<SignatureName, Promise<HTMLImageElement | undefined>>();

/** Load the detail image. Without it the look keeps its vertex paint. */
export async function loadAvatarTexture(name: SignatureName) {
    const url = await avatarTextureUrl(name).catch(() => undefined);
    if (!url || typeof Image === "undefined") return;
    const cached = loading.get(name);
    if (cached) return cached;
    const pending = new Promise<HTMLImageElement | undefined>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => {
            loading.delete(name);
            resolve(undefined);
        };
        image.src = url;
    });
    loading.set(name, pending);
    return pending;
}

export type LookTexture = HTMLImageElement | ImageData;
type TextureUse = "preview" | "mesh";

/** The detail of a borrowed bottom goes below the outfit's. A missing half would shade the other one wrongly. */
function bottomTexture(outfit: ImageData | undefined, bottom: ImageData | undefined) {
    if (!outfit || !bottom) return;
    const pixels = new ImageData(outfit.width, outfit.height + bottom.height);
    pixels.data.set(outfit.data);
    pixels.data.set(bottom.data, outfit.data.length);
    return pixels;
}

/** Reuse the outfit texture unless a different face or bottom needs its own detail. */
export async function loadLookTexture(name: SignatureName, style: Wardrobe, usage: TextureUse = "preview",
    load: (name: SignatureName) => Promise<LookTexture | undefined> = loadAvatarTexture): Promise<LookTexture | undefined> {
    const face = faceSource(name, style), bottom = bottomSource(name, style);
    if (!face && !bottom) return load(name);
    const [outfit, portrait, lower] = (await Promise.all([load(name), face && load(face), bottom && load(bottom)]))
        .map(image => image && readAvatarTexturePixels(image, usage));
    const upper = outfit && portrait ? faceTexture(outfit, portrait) : outfit;
    return bottom ? bottomTexture(upper, lower) : upper;
}

const texturePixels = new WeakMap<HTMLImageElement, ImageData>();
/** Software previews share pixels. A 3D mesh may borrow them but needs new pixels only while painting. */
export function readAvatarTexturePixels(image: LookTexture, usage: TextureUse = "preview"): ImageData | undefined {
    if ("data" in image) return image;
    const cached = texturePixels.get(image);
    if (cached) return cached;
    if (image.width !== 1536 || image.height !== 1024) return undefined;
    const { context: ctx } = drawingCanvas(image.width, image.height);
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height);
    if (usage === "preview") texturePixels.set(image, pixels);
    return pixels;
}

/** The detail image a raster samples through each vertex UV. */
export type AvatarProjection = { texture: ImageData };

function sample(source: Uint8ClampedArray, row: number, nextRow: number,
    column: number, u: number, v: number, channel: number,
) {
    const first = (row + column) * 4 + channel;
    const next = (nextRow + column) * 4 + channel;
    return (source[first]! * (1 - u) + source[first + 4]! * u) * (1 - v) +
        (source[next]! * (1 - u) + source[next + 4]! * u) * v;
}

let depthScratch = new Float32Array(0);
let rasterScratch = new Uint8ClampedArray(0);

export type RasterOptions = { outline?: boolean; supersample?: number; sharpen?: boolean };

/** Depth-test, light and outline faces. A face with UVs samples the detail image; others use vertex paint. */
export function paintAvatarFaces(ctx: RasterContext, faces: AvatarFace[],
    transform: (vertex: Vec3, center?: number) => Vec3, center: number, unit: number, art?: AvatarProjection,
    options?: RasterOptions,
) {
    const { width: outWidth, height: outHeight } = ctx.canvas;
    const ss = Math.max(1, Math.min(2, Math.floor(options?.supersample ?? 1)));
    const width = outWidth * ss;
    const height = outHeight * ss;
    const scaledUnit = unit * ss;
    const pixels = ctx.createImageData(outWidth, outHeight);
    const totalPixels = width * height;
    if (depthScratch.length < totalPixels) depthScratch = new Float32Array(totalPixels);
    const depth = depthScratch.subarray(0, totalPixels).fill(-Infinity);
    let data: Uint8ClampedArray;
    if (ss === 1) {
        data = pixels.data;
    } else {
        const byteCount = totalPixels * 4;
        if (rasterScratch.length < byteCount) rasterScratch = new Uint8ClampedArray(byteCount);
        data = rasterScratch.subarray(0, byteCount);
        data.fill(0);
    }
    const source = art?.texture.data;
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    const smoothstep = (lower: number, upper: number, value: number) => {
        const t = clamp((value - lower) / (upper - lower));
        return t * t * (3 - 2 * t);
    };
    const project = (vertex: Vec3): Vec3 => {
        const [x, y, z] = transform(vertex, center);
        return [width / 2 + x * scaledUnit, height / 2 - y * scaledUnit, z];
    };

    for (const { vertices, normals, normal, color, vertexColors, detailUVs } of faces) {
        if (transform(normal)[2] <= 0) continue;
        const [p, q, r] = vertices.map(project) as [Vec3, Vec3, Vec3];
        const area = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
        if (Math.abs(area) < 1e-7) continue;
        const left = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0])));
        const right = Math.min(width - 1, Math.floor(Math.max(p[0], q[0], r[0])));
        const top = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1])));
        const bottom = Math.min(height - 1, Math.floor(Math.max(p[1], q[1], r[1])));
        const [na, nb, nc] = normals;
        const viewA = transform(na);
        const viewB = transform(nb);
        const viewC = transform(nc);
        const lighting = ([nx, ny, nz]: Vec3) => -.38 * nx + .72 * ny + .58 * nz;
        const la = lighting(viewA);
        const lb = lighting(viewB);
        const lc = lighting(viewC);
        const [ca, cb, cc] = vertexColors ?? [color, color, color];
        for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
            const fx = x + .5 - r[0], fy = y + .5 - r[1];
            const u = ((q[1] - r[1]) * fx + (r[0] - q[0]) * fy) / area;
            const v = ((r[1] - p[1]) * fx + (p[0] - r[0]) * fy) / area;
            const w = 1 - u - v;
            if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
            const index = y * width + x;
            const pointDepth = p[2] * u + q[2] * v + r[2] * w;
            if (pointDepth <= depth[index]!) continue;
            depth[index] = pointDepth;

            const vny = viewA[1] * u + viewB[1] * v + viewC[1] * w;
            const vnz = Math.max(0, viewA[2] * u + viewB[2] * v + viewC[2] * w);
            const directional = la * u + lb * v + lc * w;
            const rim = Math.pow(1 - vnz, 2.5) * smoothstep(-.2, .75, vny + .3) * .18;
            const contour = smoothstep(.20, .02, vnz) * .24;

            const target = index * 4;
            const wrap = .84 + .21 * (directional * .5 + .5);
            const rimTint = [1.0, .91, .72] as const;
            const inkColor = [36, 27, 23] as const;
            if (source && art && detailUVs) {
                const [a, b, c] = detailUVs;
                const { width, height } = art.texture;
                const s = Math.min(width - 1, Math.max(0, (a[0] * u + b[0] * v + c[0] * w) * width - .5));
                const t = Math.min(height - 1, Math.max(0, (a[1] * u + b[1] * v + c[1] * w) * height - .5));
                const column = Math.min(width - 2, Math.floor(s)), row = Math.min(height - 2, Math.floor(t));
                for (const channel of [0, 1, 2] as const) {
                    const wash = sample(source, row * width, (row + 1) * width, column, s - column, t - row, channel) / 128;
                    const tint = ca[channel] * u + cb[channel] * v + cc[channel] * w;
                    const lit = Math.min(1, tint * wash * wrap + rim * rimTint[channel]) * 255;
                    data[target + channel] = lit * (1 - contour) + inkColor[channel] * contour;
                }
            } else {
                const light = vertexColors ? .88 + .17 * (directional * .5 + .5) : .64 + .36 * Math.max(0, directional);
                for (const channel of [0, 1, 2] as const) {
                    const base = ca[channel] * u + cb[channel] * v + cc[channel] * w;
                    const lit = Math.min(1, base * light + rim * rimTint[channel]) * 255;
                    data[target + channel] = lit * (1 - contour) + inkColor[channel] * contour;
                }
            }
            data[target + 3] = 255;
        }
    }
    if (options?.outline) outlinePixels(data, width, height, [36, 27, 23], ss > 1 ? 235 : 210);
    if (ss > 1) downsampleBox(data, outWidth, outHeight, ss, pixels.data);
    if (options?.sharpen) sharpenPixels(pixels.data, outWidth, outHeight);
    ctx.putImageData(pixels, 0, 0);
}
