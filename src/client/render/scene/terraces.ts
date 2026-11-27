import type { Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { districts } from "../../../domain/valley-map";
import { LEVEL_HEIGHT, TERRAIN_PAD, type SceneState } from "./projection";
import { addRaster, type TerrainLayer } from "./scenery";
import { paintStairs } from "./stairs-art";
import { paintBackRims, paintFaces, paintFallFoam, paintFootShadows, paintSnow, type Rock } from "./terrace-art";
import { hidesGround, outlineOf, tracePolygon } from "./terrace-geometry";
import { drawingCanvas } from "../canvas";

/**
 * Terraced terrain for the baked district canvas. Ground is painted once per level, lifted by
 * LEVEL_HEIGHT and clipped to that level's tile columns, so every existing ground painter works on
 * plateaus unchanged. The iso camera looks from +x+z, so only south (+z) and east (+x) cliff faces
 * are visible; a higher level never paints over nearer, lower ground.
 */

type Painter = (state: SceneState, ctx: CanvasRenderingContext2D, layers: TerrainLayer[]) => Generator<unknown, void>;

export type { Rock };

/**
 * Run a ground painter once per terrace level. A flat district runs it once, exactly as before.
 * Layers are kept only from the pass that matches their tile's level.
 */
export function* paintTerraces(state: SceneState, ctx: CanvasRenderingContext2D, layers: TerrainLayer[],
    painter: Painter, rock: Rock, skipGroundArt = false) {
    const zone = state.zone;
    const { terrain, size } = districts[zone]!;
    if (terrain.maxLevel === 0) {
        yield* painter(state, ctx, layers);
        return;
    }
    const stairs: Tile[] = [];
    for (let level = 0; level <= terrain.maxLevel; level++) {
        const columns: Tile[] = [];
        for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
            if (terrain.level(x, z) === level) columns.push([x, z]);
        }
        if (!columns.length) continue;
        const lift = level * LEVEL_HEIGHT;
        ctx.save();
        if (level > 0 && !skipGroundArt) {
            state.groundLift = 0;
            ctx.beginPath();
            for (const [x, z] of columns) tracePolygon(ctx, outlineOf(state, x, z));
            ctx.clip();
        }
        const pass: TerrainLayer[] = [];
        try {
            const job = painter(state, ctx, pass);
            for (;;) {
                state.groundLift = lift;
                if (job.next().done) break;
                yield;
            }
            if (!skipGroundArt) {
                state.groundLift = lift;
                if (level >= (rock.snowline ?? Infinity)) paintSnow(ctx, state, columns, level - rock.snowline! + 1);
                paintFootShadows(ctx, state, level);
                paintFallFoam(ctx, state, level);
                if (level > 0) paintBackRims(ctx, state, columns, level);
                state.groundLift = 0;
                for (const [x, z] of columns) {
                    paintFaces(ctx, state, x, z, rock);
                    if (terrain.kind(x, z) === Ground.Stairs) stairs.push([x, z]);
                }
            }
        } finally {
            ctx.restore();
            state.groundLift = undefined;
        }
        for (const layer of pass) {
            const tx = Math.floor(layer.tile[0]), tz = Math.floor(layer.tile[1]);
            if (terrain.level(tx, tz) !== level) continue;
            // Props on a terrace sort after the occluder of their own column.
            if (level > 0) layer.depth = Math.max(layer.depth, tx + tz + .05);
            layers.push(layer);
        }
        yield;
    }
    // Both landings must already exist so the stair apron joins the higher trail.
    stairs.sort(([ax, az], [bx, bz]) => ax + az - bx - bz);
    for (const [x, z] of stairs) paintStairs(ctx, state, x, z, rock);
}

/**
 * Cut raised columns back out of the baked canvas as sorted sprites, so a cliff covers a walker or
 * tree behind it. Columns on one diagonal share a sprite in short runs to keep culling tight.
 */
export function addTerraceOccluders(state: SceneState, canvas: HTMLCanvasElement, layers: TerrainLayer[], pad = TERRAIN_PAD) {
    const { terrain, size } = districts[state.zone]!;
    if (terrain.maxLevel === 0) return;
    const groups = new Map<string, Tile[]>();
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        if (!hidesGround(state.zone, x, z)) continue;
        const key = `${x + z}:${Math.floor((x - z + size) / 5)}`;
        groups.set(key, [...groups.get(key) ?? [], [x, z]]);
    }
    state.groundLift = 0;
    for (const tiles of groups.values()) {
        const outlines = tiles.map(([x, z]) => outlineOf(state, x, z, true));
        const points = outlines.flat();
        const left = Math.floor(Math.min(...points.map(([px]) => px))) - 1;
        const top = Math.floor(Math.min(...points.map(([, py]) => py))) - 1;
        const width = Math.ceil(Math.max(...points.map(([px]) => px))) + 1 - left;
        const height = Math.ceil(Math.max(...points.map(([, py]) => py))) + 1 - top;
        let sprite: HTMLCanvasElement | undefined;
        const cut = () => {
            if (sprite) return sprite;
            const { canvas: cutSprite, context: ctx } = drawingCanvas(width, height);
            sprite = cutSprite;
            ctx.translate(-left, -top);
            ctx.beginPath();
            for (const outline of outlines) tracePolygon(ctx, outline);
            ctx.clip();
            ctx.drawImage(canvas, -pad, 0);
            return sprite;
        };
        const [x, z] = tiles[0]!;
        addRaster(layers, [x, z], { canvas: cut, left, top, width, height });
        layers[layers.length - 1]!.depth = x + z + .02;
    }
    state.groundLift = undefined;
}
