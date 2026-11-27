import type { AvatarFace } from "./avatar-raster";
import type { Vec3 } from "../creature-models";

import { dyeChannel, type AvatarDyes, type SignatureName } from "./avatar-signatures";

const urls = {
    rowan: new URL("../../../../art/characters/concepts/rowan-projection.webp", import.meta.url).href,
    jun: new URL("../../../../art/characters/concepts/jun-projection.webp", import.meta.url).href,
    mira: new URL("../../../../art/characters/concepts/mira-projection.webp", import.meta.url).href,
    "mira-autumn": new URL("../../../../art/characters/concepts/mira-autumn-projection.webp", import.meta.url).href,
    kit: new URL("../../../../art/characters/concepts/kit-projection.webp", import.meta.url).href,
    "ren": new URL("../../../../art/characters/concepts/ren-projection.webp", import.meta.url).href,
    "mei": new URL("../../../../art/characters/concepts/mei-projection.webp", import.meta.url).href,
    "rowan-autumn": new URL("../../../../art/characters/concepts/rowan-autumn-projection.webp", import.meta.url).href,
    "jun-autumn": new URL("../../../../art/characters/concepts/jun-autumn-projection.webp", import.meta.url).href,
    "kit-autumn": new URL("../../../../art/characters/concepts/kit-autumn-projection.webp", import.meta.url).href,
    "ren-autumn": new URL("../../../../art/characters/concepts/ren-autumn-projection.webp", import.meta.url).href,
    "mei-autumn": new URL("../../../../art/characters/concepts/mei-autumn-projection.webp", import.meta.url).href,
    "rowan-personal": new URL("../../../../art/characters/concepts/rowan-personal-projection.webp", import.meta.url).href,
    "jun-personal": new URL("../../../../art/characters/concepts/jun-personal-projection.webp", import.meta.url).href,
    "mira-personal": new URL("../../../../art/characters/concepts/mira-personal-projection.webp", import.meta.url).href,
    "kit-personal": new URL("../../../../art/characters/concepts/kit-personal-projection.webp", import.meta.url).href,
    "ren-personal": new URL("../../../../art/characters/concepts/ren-personal-projection.webp", import.meta.url).href,
    "mei-personal": new URL("../../../../art/characters/concepts/mei-personal-projection.webp", import.meta.url).href,
};

export type RasterContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function avatarProjectionUrl(name: SignatureName) {
    return urls[name];
}

const loading = new Map<SignatureName, Promise<HTMLImageElement | undefined>>();

export function loadAvatarProjection(name: SignatureName) {
    if (typeof Image === "undefined") return Promise.resolve(undefined);
    const cached = loading.get(name);
    if (cached) return cached;
    const pending = new Promise<HTMLImageElement | undefined>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => {
            loading.delete(name);
            resolve(undefined);
        };
        image.src = urls[name];
    });
    loading.set(name, pending);
    return pending;
}

const texturePixels = new WeakMap<HTMLImageElement, ImageData>();
export function readProjectionPixels(image: HTMLImageElement): ImageData | undefined {
    const cached = texturePixels.get(image);
    if (cached) return cached;
    if (image.width !== 1536 || image.height !== 1024) return undefined;
    const surface = document.createElement("canvas");
    surface.width = image.width;
    surface.height = image.height;
    const ctx = surface.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, surface.width, surface.height);
    texturePixels.set(image, pixels);
    return pixels;
}

export function usesLongHairProjection(signature?: SignatureName) {
    return signature === "mira-autumn" || signature === "kit-autumn" ||
        signature === "mei-autumn" || signature === "mei" || signature === "mei-personal" ||
        signature === "kit-personal" || signature === "mira-personal";
}

export type AvatarProjection = { texture: ImageData; dyes: AvatarDyes; signature: SignatureName };

function sample(source: Uint8ClampedArray, row: number, nextRow: number,
    column: number, u: number, v: number, channel: number,
) {
    const first = (row + column) * 4 + channel;
    const next = (nextRow + column) * 4 + channel;
    return (source[first]! * (1 - u) + source[first + 4]! * u) * (1 - v) +
        (source[next]! * (1 - u) + source[next + 4]! * u) * v;
}

function sampleSharpened(source: Uint8ClampedArray, row: number, nextRow: number,
    column: number, u: number, v: number, channel: number,
) {
    const c = sample(source, row, nextRow, column, u, v, channel);
    const leftCol = Math.max(0, column - 1);
    const rightCol = Math.min(1534, column + 1);
    const prevRow = Math.max(0, row - 1536);
    const afterRow = Math.min(1023 * 1536, nextRow + 1536);
    const blur = (
        sample(source, row, nextRow, leftCol, u, v, channel) +
        sample(source, row, nextRow, rightCol, u, v, channel) +
        sample(source, prevRow, row, column, u, v, channel) +
        sample(source, nextRow, afterRow, column, u, v, channel)
    ) * .25;
    return Math.max(0, Math.min(255, c + (c - blur) * .32));
}

let outlineScratch = new Uint8ClampedArray(0);
let depthScratch = new Float32Array(0);
let rasterScratch = new Uint8ClampedArray(0);

function outlinePixels(data: Uint8ClampedArray, width: number, height: number,
    ink: readonly [number, number, number], alpha: number,
) {
    if (outlineScratch.length < data.length) outlineScratch = new Uint8ClampedArray(data.length);
    outlineScratch.set(data);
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

export function paintSilhouetteOutline(
    ctx: RasterContext,
    ink: readonly [number, number, number] = [36, 27, 23],
    alpha = 210,
) {
    const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    outlinePixels(image.data, image.width, image.height, ink, alpha);
    ctx.putImageData(image, 0, 0);
}

export function paintIllustratedAvatar(ctx: RasterContext, faces: AvatarFace[],
    transform: (vertex: Vec3, center?: number) => Vec3, center: number, unit: number, art?: AvatarProjection,
    options?: { outline?: boolean; supersample?: number },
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
    const longAutumnHair = art && usesLongHairProjection(art.signature);
    const scale = 1004 / 3.16;
    const clamp = (value: number) => Math.max(0, Math.min(1, value));
    const smoothstep = (lower: number, upper: number, value: number) => {
        const t = clamp((value - lower) / (upper - lower));
        return t * t * (3 - 2 * t);
    };
    const project = (vertex: Vec3): Vec3 => {
        const [x, y, z] = transform(vertex, center);
        return [width / 2 + x * scaledUnit, height / 2 - y * scaledUnit, z];
    };

    for (const { vertices, normals, normal, color, vertexColors, paintMasks, textureVertices, textureWeights } of faces) {
        if (transform(normal)[2] <= 0) continue;
        const [p, q, r] = vertices.map(project) as [Vec3, Vec3, Vec3];
        const area = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
        if (Math.abs(area) < 1e-7) continue;
        const left = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0])));
        const right = Math.min(width - 1, Math.floor(Math.max(p[0], q[0], r[0])));
        const top = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1])));
        const bottom = Math.min(height - 1, Math.floor(Math.max(p[1], q[1], r[1])));
        const [a, b, c] = textureVertices ?? vertices;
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
            if (source && art && paintMasks) {
                const px = (a[0] * u + b[0] * v + c[0] * w) * scale;
                const py = 1010 - (a[1] * u + b[1] * v + c[1] * w) * scale;
                const pz = (a[2] * u + b[2] * v + c[2] * w) * scale;
                const nx = na[0] * u + nb[0] * v + nc[0] * w;
                const nz = na[2] * u + nb[2] * v + nc[2] * w;
                const head = 1 - smoothstep(143, 176, py);
                const forwardSkin = (1 - smoothstep(32, 52, Math.abs(px))) * smoothstep(46, 66, py) *
                    (1 - smoothstep(156, 182, py)) * smoothstep(-10, 16, pz);
                const forwardNeck = (1 - smoothstep(22, 36, Math.abs(px))) * smoothstep(134, 152, py) *
                    (1 - smoothstep(178, 198, py)) * smoothstep(-.15, .35, nz);
                const faceGuard = Math.max(forwardSkin, forwardNeck) * smoothstep(-.10, .28, nz);
                let front = smoothstep(-.46, .46, nz) * (1 - head) + smoothstep(-13, 18, pz) * head;
                let side = smoothstep(.46, .96, Math.abs(nx));
                side *= 1 - .94 * smoothstep(74, 104, Math.abs(px)) *
                    smoothstep(300, 336, py) * (1 - smoothstep(516, 556, py));
                side *= 1 - .54 * smoothstep(440, 486, py) * (1 - smoothstep(764, 808, py));
                side *= 1 - .42 * smoothstep(144, 180, py) * (1 - smoothstep(435, 476, py));
                const headSide = smoothstep(.38, .84, Math.abs(nx));
                const headProfile = (1 - smoothstep(12, 34, pz)) * smoothstep(-46, -24, pz) * headSide;
                side = side * (1 - head) + headProfile * head;
                side *= 1 - faceGuard;
                front = front * (1 - faceGuard) + faceGuard;
                if (longAutumnHair) {
                    // Frontal/rear painting matches the wide locks. The profile
                    // sheet has exposed skin and collar at the same depth.
                    const locks = smoothstep(29, 56, Math.abs(px)) *
                        (1 - smoothstep(195, 262, py)) * smoothstep(51, 82, py);
                    side *= 1 - .96 * locks;
                    front = front * (1 - locks) + smoothstep(-35, 4, pz) * locks;
                }
                const vRow = Math.max(0, Math.min(1023, py));
                const row = Math.floor(vRow), nextRow = Math.min(row + 1, 1023);
                const av = vRow - row;
                const rowStart = row * 1536;
                const nextStart = nextRow * 1536;
                const uf = 323 + px, ur = 1212 - px, us = 756 + pz;
                const xf = Math.floor(uf), xr = Math.floor(ur), xs = Math.floor(us);
                const [ma, mb, mc] = paintMasks;
                const weight = textureWeights ? textureWeights[0] * u + textureWeights[1] * v + textureWeights[2] * w : 1;
                const coat = ma[0] * u + mb[0] * v + mc[0] * w;
                const hair = ma[1] * u + mb[1] * v + mc[1] * w;
                const skin = ma[2] * u + mb[2] * v + mc[2] * w;
                const wrap = .84 + .21 * (directional * .5 + .5);
                const rimTint = [1.0, .91, .72] as const;
                const inkColor = [36, 27, 23] as const;
                for (const channel of [0, 1, 2] as const) {
                    const base = (sampleSharpened(source, rowStart, nextStart, xf, uf - xf, av, channel) * front +
                        sampleSharpened(source, rowStart, nextStart, xr, ur - xr, av, channel) * (1 - front)) * (1 - side) +
                        sampleSharpened(source, rowStart, nextStart, xs, us - xs, av, channel) * side;
                    const dyed = dyeChannel(base / 255, coat, hair, skin, art.dyes, channel);
                    const tint = ca[channel] * u + cb[channel] * v + cc[channel] * w;
                    const mixed = tint * (1 - weight) + dyed * weight;
                    const lit = Math.min(1, mixed * wrap + rim * rimTint[channel]) * 255;
                    data[target + channel] = lit * (1 - contour) + inkColor[channel] * contour;
                }
            } else {
                const light = vertexColors ? .88 + .17 * (directional * .5 + .5) : .64 + .36 * Math.max(0, directional);
                const rimTint = [1.0, .91, .72] as const;
                const inkColor = [36, 27, 23] as const;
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
    ctx.putImageData(pixels, 0, 0);
}
