import { paintSilhouetteOutline } from "./avatar/avatar-projection";
import { creatures, faceNormal, type Vec3 } from "./creature-models";
import { Form } from "../../domain/story";

let sprites: HTMLCanvasElement[] | undefined;
const atlasSprites = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

// World sprites occupy at most 94 pixels at 1× zoom. Keep more source detail for zoom and high-DPI displays.
export function creatureAtlasSprite(source: HTMLCanvasElement) {
    const cached = atlasSprites.get(source);
    if (cached) return cached;
    const sprite = document.createElement("canvas");
    sprite.width = 176;
    sprite.height = 192;
    sprite.getContext("2d")!.drawImage(source, 0, 0, sprite.width, sprite.height);
    atlasSprites.set(source, sprite);
    return sprite;
}

export function creatureSprites() {
    return sprites ??= Object.values(creatures).map((meshes) => {
        const sprite = document.createElement("canvas");
        sprite.width = 228;
        sprite.height = 248;
        const context = sprite.getContext("2d")!;
        const faces = meshes.flatMap(({ vertices, faces, color }) => {
            const rgb = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
            return faces.flatMap(([i, j, k]) => {
                const points = [vertices[i]!, vertices[j]!, vertices[k]!] as const;
                const [x, y, z] = faceNormal(...points);
                if (x * .43 + y * .47 + z * .76 <= 0) return [];
                const light = .72 + .32 * Math.max(0, -x * .38 + y * .83 + z * .42);
                const depth = points.reduce((total, [px, py, pz]) =>
                    total + px * .43 + py * .47 + pz * .76, 0);
                return [{ points, color: `rgb(${rgb.map((v) => Math.round(v * light)).join(" ")})`, depth }];
            });
        }).sort((a, b) => a.depth - b.depth);
        const project = ([x, y, z]: Vec3): [number, number] =>
            [114 + (x * .87 - z * .49) * 104, 204 + (x * .23 + z * .40 - y * .88) * 104];
        for (const face of faces) {
            context.beginPath();
            context.moveTo(...project(face.points[0]));
            context.lineTo(...project(face.points[1]));
            context.lineTo(...project(face.points[2]));
            context.closePath();
            context.fillStyle = face.color;
            context.strokeStyle = face.color;
            context.lineWidth = 1;
            context.fill();
            context.stroke();
        }
        paintSilhouetteOutline(context, [38, 29, 25], 195);
        return sprite;
    });
}

export function drawCreature(
    ctx: CanvasRenderingContext2D, sprites: HTMLCanvasElement[], form: number,
    x: number, y: number, lift: number,
    emit?: (source: HTMLCanvasElement, x: number, y: number, size: number) => void,
) {
    const size = form === Form.Rillkin ? 70 : 94;
    const source = sprites[form] ?? sprites[0]!;
    const left = x - size / 2;
    const top = y - size * .91 - lift;
    if (emit) emit(creatureAtlasSprite(source), left, top, size);
    else ctx.drawImage(source, left, top, size, size);
}

export function wildSprite(index: number) {
    return 3 + index;
}
