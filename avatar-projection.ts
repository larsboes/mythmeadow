import type { AvatarFace } from "./avatar-render";
import type { Vec3 } from "./creature-models";

import { dyeChannel, type AvatarDyes, type SignatureName } from "./avatar-signatures";

const urls = {
    rowan: new URL("./art/characters/concepts/rowan-projection.webp", import.meta.url).href,
    jun: new URL("./art/characters/concepts/jun-projection.webp", import.meta.url).href,
    mira: new URL("./art/characters/concepts/mira-projection.webp", import.meta.url).href,
    "mira-autumn": new URL("./art/characters/concepts/mira-autumn-projection.webp", import.meta.url).href,
    kit: new URL("./art/characters/concepts/kit-projection.webp", import.meta.url).href,
    "ren": new URL("./art/characters/concepts/ren-projection.webp", import.meta.url).href,
    "mei": new URL("./art/characters/concepts/mei-projection.webp", import.meta.url).href,
    "rowan-autumn": new URL("./art/characters/concepts/rowan-autumn-projection.webp", import.meta.url).href,
    "jun-autumn": new URL("./art/characters/concepts/jun-autumn-projection.webp", import.meta.url).href,
    "kit-autumn": new URL("./art/characters/concepts/kit-autumn-projection.webp", import.meta.url).href,
    "ren-autumn": new URL("./art/characters/concepts/ren-autumn-projection.webp", import.meta.url).href,
    "mei-autumn": new URL("./art/characters/concepts/mei-autumn-projection.webp", import.meta.url).href,
    "rowan-personal": new URL("./art/characters/concepts/rowan-personal-projection.webp", import.meta.url).href,
    "jun-personal": new URL("./art/characters/concepts/jun-personal-projection.webp", import.meta.url).href,
    "mira-personal": new URL("./art/characters/concepts/mira-personal-projection.webp", import.meta.url).href,
    "kit-personal": new URL("./art/characters/concepts/kit-personal-projection.webp", import.meta.url).href,
    "ren-personal": new URL("./art/characters/concepts/ren-personal-projection.webp", import.meta.url).href,
    "mei-personal": new URL("./art/characters/concepts/mei-personal-projection.webp", import.meta.url).href,
};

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

export function paintIllustratedAvatar(ctx: CanvasRenderingContext2D, faces: AvatarFace[],
    transform: (vertex: Vec3, center?: number) => Vec3, center: number, unit: number, art?: AvatarProjection,
) {
    const { width, height } = ctx.canvas;
    const pixels = ctx.createImageData(width, height);
    const depth = new Float32Array(width * height).fill(-Infinity);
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
        return [width / 2 + x * unit, height / 2 - y * unit, z];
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
        const lighting = (n: Vec3) => {
            const [nx, ny, nz] = transform(n);
            return -.4 * nx + .72 * ny + .56 * nz;
        };
        const la = vertexColors ? 0 : lighting(na);
        const lb = vertexColors ? 0 : lighting(nb);
        const lc = vertexColors ? 0 : lighting(nc);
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

            const target = index * 4;
            if (source && art && paintMasks) {
                const px = (a[0] * u + b[0] * v + c[0] * w) * scale;
                const py = 1010 - (a[1] * u + b[1] * v + c[1] * w) * scale;
                const pz = (a[2] * u + b[2] * v + c[2] * w) * scale;
                const nx = na[0] * u + nb[0] * v + nc[0] * w;
                const nz = na[2] * u + nb[2] * v + nc[2] * w;
                const head = 1 - smoothstep(143, 176, py);
                let front = smoothstep(-.46, .46, nz) * (1 - head) + smoothstep(-13, 18, pz) * head;
                let side = smoothstep(.46, .96, Math.abs(nx));
                side *= 1 - .94 * smoothstep(74, 104, Math.abs(px)) *
                    smoothstep(300, 336, py) * (1 - smoothstep(516, 556, py));
                side *= 1 - .54 * smoothstep(440, 486, py) * (1 - smoothstep(764, 808, py));
                side *= 1 - .42 * smoothstep(144, 180, py) * (1 - smoothstep(435, 476, py));
                const headProfile = (1 - smoothstep(15, 37, pz)) * smoothstep(-46, -24, pz);
                side = side * (1 - head) + headProfile * head;
                if (longAutumnHair) {
                    // Frontal/rear painting matches the wide locks. The profile
                    // sheet has exposed skin and collar at the same depth.
                    const locks = smoothstep(29, 56, Math.abs(px)) *
                        (1 - smoothstep(195, 262, py)) * smoothstep(51, 82, py);
                    side *= 1 - .96 * locks;
                    front = front * (1 - locks) + smoothstep(-35, 4, pz) * locks;
                    const face = (1 - smoothstep(36, 54, Math.abs(px))) * smoothstep(48, 67, py) *
                        (1 - smoothstep(141, 163, py)) * smoothstep(0, 22, pz);
                    side *= 1 - face;
                    front = front * (1 - face) + face;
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
                for (const channel of [0, 1, 2] as const) {
                    const base = (sample(source, rowStart, nextStart, xf, uf - xf, av, channel) * front +
                        sample(source, rowStart, nextStart, xr, ur - xr, av, channel) * (1 - front)) * (1 - side) +
                        sample(source, rowStart, nextStart, xs, us - xs, av, channel) * side;
                    const dyed = dyeChannel(base / 255, coat, hair, skin, art.dyes, channel);
                    const tint = ca[channel] * u + cb[channel] * v + cc[channel] * w;
                    pixels.data[target + channel] = (tint * (1 - weight) + dyed * weight) * 255;
                }
            } else {
                const light = vertexColors ? 1 : .62 + .38 * Math.max(0, la * u + lb * v + lc * w);
                for (const channel of [0, 1, 2] as const) {
                    pixels.data[target + channel] = (ca[channel] * u + cb[channel] * v + cc[channel] * w) * light * 255;
                }
            }
            pixels.data[target + 3] = 255;
        }
    }
    ctx.putImageData(pixels, 0, 0);
}
