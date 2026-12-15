import type { Tile } from "../../../domain/map";
import { projectTile, type DistrictDraw, type Draw, type SceneState } from "./projection";
import { drawingCanvas } from "../canvas";

type Source = HTMLCanvasElement | (() => HTMLCanvasElement);
type Sprite = { canvas: Source; left: number; top: number; width: number; height: number };
/** `foliage` marks a tree crown that turns see-through in front of the local player. */
type Prop = { tile: Tile; depth: number; sprite: Sprite; treeId?: number; foliage?: boolean };
export type TerrainLayer = Prop | DistrictDraw;

/** Register a raster in district pixel coordinates; its depth remains in tile space. */
export function addRaster(layers: TerrainLayer[], tile: Tile, sprite: Sprite, treeId?: number, foliage = false) {
    layers.push({ tile, depth: tile[0] + tile[1], sprite, treeId, ...(foliage && { foliage }) });
}

/** Opacity of a tree drawn in front of the local player, so the player stays visible through it. */
const SEE_THROUGH_ALPHA = .42;

/** Fade a raster that is drawn after the local player and overlaps the player's screen box. */
function seeThroughAlpha(state: SceneState, x: number, y: number, width: number, height: number, depth: number) {
    const focus = state.seeThrough;
    if (!focus || depth <= focus.depth) return 1;
    const overlaps = x < focus.right && x + width > focus.left && y < focus.bottom && y + height > focus.top;
    return overlaps ? SEE_THROUGH_ALPHA : 1;
}

/**
 * Turn district-local pixel bounds into world bounds once, not with a Canvas transform per prop per frame.
 * Pass the world draw depth for foliage that should turn see-through in front of the local player.
 */
export function worldRaster(state: SceneState, layer: Prop, offsetX: number, offsetY: number, fadeDepth?: number): Pick<Draw, "paint" | "atlasPaint"> {
    const { canvas, left, top, width, height } = layer.sprite;
    const x = left + offsetX, y = top + offsetY;
    const source = typeof canvas === "function" ? canvas : () => canvas;
    const alpha = () => fadeDepth === undefined ? 1 : seeThroughAlpha(state, x, y, width, height, fadeDepth);
    return {
        paint: () => {
            const opacity = alpha();
            if (opacity < 1) state.context.globalAlpha = opacity;
            state.context.drawImage(source(), x, y, width, height);
            state.context.globalAlpha = 1;
        },
        atlasPaint: (atlas) => atlas.add(source(), [x, y, width, 0, 0, height], alpha()),
    };
}

/** Place a reusable raster at a tile with a sprite-local anchor and optional scale. */
export function placeSceneSprite(
    state: SceneState, layers: TerrainLayer[], tile: Tile,
    { canvas, left, top }: { canvas: HTMLCanvasElement; left: number; top: number }, scale = 1, treeId?: number, foliage = false,
) {
    const [x, y] = projectTile(state, ...tile);
    addRaster(layers, tile, { canvas, left: x - left * scale, top: y - top * scale,
        width: canvas.width * scale, height: canvas.height * scale }, treeId, foliage);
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
