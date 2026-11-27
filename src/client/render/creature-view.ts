import { downsampleBox, paintSilhouetteOutline } from "./avatar/avatar-projection";
import { creatures, faceNormal, type Vec3 } from "./creature-models";
import { Form } from "../../domain/story";

let sprites: HTMLCanvasElement[] | undefined;

// World sprites occupy at most 94 pixels at 1× zoom. Bake 2× supersampled into 176×192 for crisp edges and atlas fit.
export function creatureAtlasSprite(source: HTMLCanvasElement) {
    return source;
}

export function creatureSprites() {
    return sprites ??= Object.values(creatures).map((meshes) => {
        const width = 176, height = 192, ss = 2;
        const ssCanvas = document.createElement("canvas");
        ssCanvas.width = width * ss;
        ssCanvas.height = height * ss;
        const ssCtx = ssCanvas.getContext("2d")!;
        const faces = meshes.flatMap(({ vertices, faces, color }) => {
            const rgb = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
            return faces.flatMap(([i, j, k]) => {
                const points = [vertices[i]!, vertices[j]!, vertices[k]!] as const;
                const [x, y, z] = faceNormal(...points);
                const facing = x * .43 + y * .47 + z * .76;
                if (facing <= 0) return [];
                const light = .66 + .38 * Math.max(0, -x * .38 + y * .83 + z * .42);
                const rim = Math.pow(1 - Math.max(0, facing), 2.2) * .14;
                const depth = points.reduce((total, [px, py, pz]) =>
                    total + px * .43 + py * .47 + pz * .76, 0);
                const shade = (v: number, c: number) => Math.min(255, Math.round(v * light + rim * c));
                return [{ points, color: `rgb(${shade(rgb[0]!, 255)} ${shade(rgb[1]!, 232)} ${shade(rgb[2]!, 184)})`, depth }];
            });
        }).sort((a, b) => a.depth - b.depth);
        const project = ([x, y, z]: Vec3): [number, number] =>
            [176 + (x * .87 - z * .49) * 160, 316 + (x * .23 + z * .40 - y * .88) * 160];
        for (const face of faces) {
            ssCtx.beginPath();
            ssCtx.moveTo(...project(face.points[0]));
            ssCtx.lineTo(...project(face.points[1]));
            ssCtx.lineTo(...project(face.points[2]));
            ssCtx.closePath();
            ssCtx.fillStyle = face.color;
            ssCtx.strokeStyle = face.color;
            ssCtx.lineWidth = 1.2;
            ssCtx.fill();
            ssCtx.stroke();
        }
        paintSilhouetteOutline(ssCtx, [38, 29, 25], 225);
        const ssData = ssCtx.getImageData(0, 0, ssCanvas.width, ssCanvas.height).data;
        const sprite = document.createElement("canvas");
        sprite.width = width;
        sprite.height = height;
        const outCtx = sprite.getContext("2d")!;
        const outImage = outCtx.createImageData(width, height);
        downsampleBox(ssData, width, height, ss, outImage.data);
        outCtx.putImageData(outImage, 0, 0);
        return sprite;
    });
}

export function drawCreature(
    ctx: CanvasRenderingContext2D, sprites: HTMLCanvasElement[], form: number,
    x: number, y: number, lift: number,
    emit?: (source: HTMLCanvasElement, x: number, y: number, size: number) => void,
) {
    const size = form === Form.Rillkin ? 50 : 62;
    const source = sprites[form] ?? sprites[0]!;
    const left = x - size / 2;
    const top = y - size * .91 - lift;
    if (emit) emit(creatureAtlasSprite(source), left, top, size);
    else ctx.drawImage(source, left, top, size, size);
}

export function wildSprite(index: number) {
    return 3 + index;
}
