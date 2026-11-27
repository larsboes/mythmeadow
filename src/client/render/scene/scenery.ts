import type { Tile } from "../../../domain/map";
import { projectTile, type DistrictDraw, type Draw, type SceneState } from "./projection";
import { drawingCanvas } from "../canvas";

type Source = HTMLCanvasElement | (() => HTMLCanvasElement);
type Sprite = { canvas: Source; left: number; top: number; width: number; height: number };
type Prop = { tile: Tile; depth: number; sprite: Sprite; treeId?: number };
export type TerrainLayer = Prop | DistrictDraw;

/** Register a raster in district pixel coordinates; its depth remains in tile space. */
export function addRaster(layers: TerrainLayer[], tile: Tile, sprite: Sprite, treeId?: number) {
    layers.push({ tile, depth: tile[0] + tile[1], sprite, treeId });
}

/** Turn district-local pixel bounds into world bounds once, not with a Canvas transform per prop per frame. */
export function worldRaster(state: SceneState, layer: Prop, offsetX: number, offsetY: number): Pick<Draw, "paint" | "atlasPaint"> {
    const { canvas, left, top, width, height } = layer.sprite;
    const x = left + offsetX, y = top + offsetY;
    const source = typeof canvas === "function" ? canvas : () => canvas;
    return {
        paint: () => state.context.drawImage(source(), x, y, width, height),
        atlasPaint: (atlas) => atlas.add(source(), [x, y, width, 0, 0, height]),
    };
}

/** Place a reusable raster at a tile with a sprite-local anchor and optional scale. */
export function placeSceneSprite(
    state: SceneState, layers: TerrainLayer[], tile: Tile,
    { canvas, left, top }: { canvas: HTMLCanvasElement; left: number; top: number }, scale = 1, treeId?: number,
) {
    const [x, y] = projectTile(state, ...tile);
    addRaster(layers, tile, { canvas, left: x - left * scale, top: y - top * scale,
        width: canvas.width * scale, height: canvas.height * scale }, treeId);
}

/** Paint one immutable Canvas sprite for use by either renderer. */
export function bakeSceneSprite(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
    const { canvas, context } = drawingCanvas(width, height);
    paint(context);
    return canvas;
}

/** Bake a sorted prop near its local origin; leave changes in light/weather to the scene layer. */
export function addScenery(
    state: SceneState, layers: TerrainLayer[], tile: Tile,
    left: number, top: number, right: number, bottom: number,
    paint: (ctx: CanvasRenderingContext2D, x: number, y: number, variant: number) => void,
    selectVariant?: () => number,
) {
    const width = left + right, height = top + bottom;
    const bake = (variant: number) => bakeSceneSprite(width, height, (ctx) => paint(ctx, left, top, variant));
    if (!selectVariant) {
        placeSceneSprite(state, layers, tile, { canvas: bake(0), left, top });
        return;
    }
    // Each finite variant gets its own immutable texture shared by Canvas and the GPU atlas.
    const variants = new Map([[0, bake(0)]]);
    const canvas = () => {
        const variant = selectVariant();
        const cached = variants.get(variant);
        if (cached) return cached;
        const next = bake(variant);
        variants.set(variant, next);
        return next;
    };
    const [x, y] = projectTile(state, ...tile);
    addRaster(layers, tile, { canvas, left: x - left, top: y - top, width, height });
}
