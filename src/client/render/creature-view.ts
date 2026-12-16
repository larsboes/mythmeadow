import type { RasterContext } from "./sprite-pixels";
import { avatarFaces, paintFaces } from "./avatar/avatar-raster";
import { creatures } from "./creature-models";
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

// Keep the three-quarter camera used by the film and scene. Leave room for Graftcairn’s feet.
const view = { yaw: -Math.atan2(.43, .76), tilt: Math.atan2(.47, Math.hypot(.43, .76)), center: .88, zoom: .8 };
const spriteWidth = 176, spriteHeight = 192;

/** Render one pose with the same depth, lighting and outline as the fitted cast. */
export function paintCreature(ctx: RasterContext, key: string, shiny: boolean) {
    const faces = avatarFaces(creatures[key]!);
    if (shiny) {
        // Preserve the brightness difference between markings and their surroundings.
        for (const face of faces) {
            const [r, g, b] = face.color;
            const light = .21 * r + .72 * g + .07 * b;
            face.color = [24 / 255 + .9 * light, 10 / 255 + .62 * light, 32 / 255 + .82 * light];
        }
    }
    paintFaces(ctx, faces, view, undefined, { outline: true, supersample: 2, sharpen: true });
}

function bakeCreature(key: string, shiny = false) {
    const started = traceScene ? performance.now() : 0;
    const { canvas: sprite, context } = drawingCanvas(spriteWidth, spriteHeight);
    paintCreature(context, key, shiny);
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
