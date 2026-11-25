import type { AvatarFace } from "./avatar-render";
import type { Vec3 } from "./creature-models";

let loading: Promise<HTMLImageElement | undefined> | undefined;

export function loadMiraProjection() {
    if (typeof Image === "undefined") return Promise.resolve(undefined);
    return loading ??= new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(undefined);
        image.src = new URL("./art/characters/concepts/mira-projection.webp", import.meta.url).href;
    });
}

let texturePixels: ImageData | undefined;
export function readProjectionPixels(image: HTMLImageElement): ImageData | undefined {
    if (texturePixels) return texturePixels;
    const surface = document.createElement("canvas");
    surface.width = image.width;
    surface.height = image.height;
    const ctx = surface.getContext("2d");
    if (!ctx || surface.width !== 1536 || surface.height !== 1024) return undefined;
    ctx.drawImage(image, 0, 0);
    texturePixels = ctx.getImageData(0, 0, surface.width, surface.height);
    return texturePixels;
}

export function paintProjectedMira(ctx: CanvasRenderingContext2D, faces: AvatarFace[],
    transform: (vertex: Vec3, center?: number) => Vec3, center: number, unit: number, texture: ImageData,
) {
    const { width, height } = ctx.canvas;
    const pixels = ctx.createImageData(width, height);
    const depth = new Float32Array(width * height).fill(-Infinity);
    const source = texture.data;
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

    for (const { vertices, normals, normal } of faces) {
        if (transform(normal)[2] <= 0) continue;
        const [p, q, r] = vertices.map(project) as [Vec3, Vec3, Vec3];
        const area = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
        if (Math.abs(area) < 1e-7) continue;
        const left = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0])));
        const right = Math.min(width - 1, Math.floor(Math.max(p[0], q[0], r[0])));
        const top = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1])));
        const bottom = Math.min(height - 1, Math.floor(Math.max(p[1], q[1], r[1])));
        const [a, b, c] = vertices;
        const [na, nb, nc] = normals;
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

            const px = (a[0] * u + b[0] * v + c[0] * w) * scale;
            const py = 1010 - (a[1] * u + b[1] * v + c[1] * w) * scale;
            const pz = (a[2] * u + b[2] * v + c[2] * w) * scale;
            const nx = na[0] * u + nb[0] * v + nc[0] * w;
            const nz = na[2] * u + nb[2] * v + nc[2] * w;
            const head = 1 - smoothstep(130, 157, py);
            const front = clamp(.5 + nz * 2.2) * (1 - head) + smoothstep(-12, 16, pz) * head;
            let side = clamp((Math.abs(nx) - .51) * 2);
            if (py > 305 && py < 540 && Math.abs(px) > 89) side *= .05;
            if (py > 460 && py < 785) side *= .46;
            if (py > 145 && py < 460) side *= .58;
            const headProfile = (1 - smoothstep(14, 33, pz)) * smoothstep(-43, -22, pz);
            side = side * (1 - head) + headProfile * head;
            const row = Math.max(0, Math.min(1023, Math.round(py))) * 1536;
            const frontPixel = (row + Math.round(323 + px)) * 4;
            const rearPixel = (row + Math.round(1212 - px)) * 4;
            const sidePixel = (row + Math.round(756 + pz)) * 4;
            const target = index * 4;
            for (let channel = 0; channel < 3; channel++) {
                pixels.data[target + channel] = (source[frontPixel + channel]! * front +
                    source[rearPixel + channel]! * (1 - front)) * (1 - side) + source[sidePixel + channel]! * side;
            }
            pixels.data[target + 3] = 255;
        }
    }
    ctx.putImageData(pixels, 0, 0);
}
