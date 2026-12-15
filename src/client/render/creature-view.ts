import { downsampleBox, outlinePixels } from "./sprite-pixels";
import { creatures, faceNormal, type Vec3 } from "./creature-models";
import { species } from "../../domain/species";
import { Form } from "../../domain/story";
import { drawingCanvas } from "./canvas";
import { sceneMeasure, traceScene } from "../scene-performance";

const formKeys = ["rillkin", "reedwake", "rainmantle"] as const;
const spriteKeys = [...formKeys, ...species.map(({ key }) => key)];
const sprites: Partial<Record<string, HTMLCanvasElement>> = Object.create(null);
const shinySprites = new Map<number, HTMLCanvasElement>();

/** Share each baked species or story form across the film, scene, and companion panels. */
export function creatureSprite(form: number) {
    const key = spriteKeys[form] ?? formKeys[Form.Rillkin];
    return sprites[key] ??= bakeCreature(key);
}

/** Use the usual silhouette with a cached shiny palette for a roster individual. */
export function companionSprite(index: number, shiny = false): HTMLCanvasElement {
    if (!shiny) return creatureSprite(wildSprite(index));
    let sprite = shinySprites.get(index);
    if (!sprite) {
        sprite = bakeCreature(species[index]!.key, true);
        shinySprites.set(index, sprite);
    }
    return sprite;
}

/** Toward the camera, and toward the key light (upper left, in front). */
const view: Vec3 = [.43, .47, .76];
const sun: Vec3 = [-.38, .83, .42];
/** Shadows lean toward a cool violet instead of only darkening, as in a painted storybook. */
const shadowTint = [74, 70, 112] as const;

function average(a: Vec3, b: Vec3, c: Vec3): Vec3 {
    const x = a[0] + b[0] + c[0], y = a[1] + b[1] + c[1], z = a[2] + b[2] + c[2];
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
}

/** Lit color: full base color in the key light, mixed toward the shadow tint away from it, plus a warm rim. */
function storybookShade(rgb: readonly number[], key: number, rim: number) {
    const light = .7 + .36 * key;
    const shadow = (1 - key) * .22;
    const channel = (index: number, warm: number) => Math.min(255, Math.round(
        rgb[index]! * light * (1 - shadow) + shadowTint[index]! * shadow + rim * warm));
    return `rgb(${channel(0, 255)} ${channel(1, 232)} ${channel(2, 184)})`;
}

function bakeCreature(key: string, shiny = false) {
    const started = traceScene ? performance.now() : 0;
    const meshes = creatures[key]!;
    // Supersample the sprite for crisp edges at scene scale and keep it small enough for the atlas.
    const width = 176, height = 192, ss = 2;
    const { canvas: ssCanvas, context: ssCtx } = drawingCanvas(width * ss, height * ss);
    const faces = meshes.flatMap(({ vertices, faces, color, normals }) => {
        const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
        const lightness = .21 * r! + .72 * g! + .07 * b!;
        // One rose-toned ramp for every species, retaining contrast between its mesh parts.
        const rgb = shiny ? [24 + .9 * lightness, 10 + .62 * lightness, 32 + .82 * lightness] : [r!, g!, b!];
        return faces.flatMap(([i, j, k]) => {
            const points = [vertices[i]!, vertices[j]!, vertices[k]!] as const;
            const flat = faceNormal(...points);
            if (flat[0] * view[0] + flat[1] * view[1] + flat[2] * view[2] <= 0) return [];
            // Light from the averaged vertex normals where the mesh has them, so curved parts shade smoothly.
            const [x, y, z] = normals ? average(normals[i]!, normals[j]!, normals[k]!) : flat;
            const facing = Math.max(0, x * view[0] + y * view[1] + z * view[2]);
            const key = Math.max(0, x * sun[0] + y * sun[1] + z * sun[2]);
            const rim = Math.pow(1 - facing, 2.2) * .14;
            const depth = points.reduce((total, [px, py, pz]) =>
                total + px * view[0] + py * view[1] + pz * view[2], 0);
            return [{ points, color: storybookShade(rgb, key, rim), depth }];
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
    const supersampled = ssCtx.getImageData(0, 0, ssCanvas.width, ssCanvas.height);
    outlinePixels(supersampled.data, supersampled.width, supersampled.height, [38, 29, 25], 225);
    const { canvas: sprite, context: outCtx } = drawingCanvas(width, height);
    const outImage = outCtx.createImageData(width, height);
    downsampleBox(supersampled.data, width, height, ss, outImage.data);
    outCtx.putImageData(outImage, 0, 0);
    if (traceScene) sceneMeasure("creature-bake", started, { key, shiny });
    return sprite;
}

export function drawCreature(
    ctx: CanvasRenderingContext2D, form: number,
    x: number, y: number, lift: number,
    emit?: (source: HTMLCanvasElement, x: number, y: number, size: number) => void,
) {
    const size = form === Form.Rillkin ? 50 : 62;
    const source = creatureSprite(form);
    const left = x - size / 2;
    const top = y - size * .91 - lift;
    if (emit) emit(source, left, top, size);
    else ctx.drawImage(source, left, top, size, size);
}

export function wildSprite(index: number) {
    return formKeys.length + index;
}
