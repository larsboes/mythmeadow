import type { Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { districts } from "../../../domain/valley-map";
import { TERRAIN_PAD, type SceneState } from "./projection";
import { paintGroundPass } from "./ground-pass";
import { addRaster, type TerrainLayer } from "./scenery";
import { paintStairs } from "./stairs-art";
import type { Rock } from "./terrace-art";
import { clipTerrace, paintTerraceOverlay, terraceLevels } from "./terrace-pass";
import type { TerraceBitmaps } from "./terrain-bake.worker";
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

/** Interleave ground, scenery, and cliff art on every level, regardless of where the art was baked. */
export function* paintTerraces(state: SceneState, ctx: CanvasRenderingContext2D, layers: TerrainLayer[],
    scenery: Painter, rock: Rock, prebaked?: ReadonlyMap<number, TerraceBitmaps>) {
    const { terrain } = districts[state.zone]!;
    const stairs: Tile[] = [];
    for (const tier of terraceLevels(state.zone)) {
        const { level, lift, columns } = tier;
        const bitmaps = prebaked?.get(level);
        // Worker art already includes the clip, including its antialiased edges.
        if (bitmaps) {
            const { bitmap, x, y } = bitmaps.ground;
            ctx.drawImage(bitmap, x, y);
        }
        ctx.save();
        const pass: TerrainLayer[] = columns ? [] : layers;
        try {
            clipTerrace(ctx, state, tier);
            const job = function* () {
                if (!bitmaps) yield* paintGroundPass(state, ctx);
                yield* scenery(state, ctx, pass);
            }();
            for (;;) {
                state.groundLift = lift;
                if (job.next().done) break;
                yield;
            }
            if (!bitmaps) yield* paintTerraceOverlay(ctx, state, tier, rock);
        } finally {
            ctx.restore();
            state.groundLift = undefined;
        }
        if (bitmaps?.overlay) {
            const { bitmap, x, y } = bitmaps.overlay;
            ctx.drawImage(bitmap, x, y);
        }
        if (!columns) return;
        for (const [x, z] of columns) if (terrain.kind(x, z) === Ground.Stairs) stairs.push([x, z]);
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
    for (const [i, [x, z]] of stairs.entries()) {
        // Each flight is several layered polygons; keep a district's stairs from filling one slice.
        if (i % 4 === 3) yield;
        paintStairs(ctx, state, x, z, rock);
    }
}

/**
 * Cut raised columns back out of the baked canvas as sorted sprites, so a cliff covers a walker or
 * tree behind it. Columns on one diagonal share a sprite in short runs to keep culling tight.
 */
export function* addTerraceOccluders(state: SceneState, canvas: HTMLCanvasElement, layers: TerrainLayer[], pad = TERRAIN_PAD, scale = 1) {
    const { terrain, size } = districts[state.zone]!;
    if (terrain.maxLevel === 0) return 0;
    let cutBytes = 0;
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
        // Align cuts to source texels so the reduced occluder samples the same ground as the base.
        const left = (Math.floor(Math.min(...points.map(([px]) => px)) * scale) - 1) / scale;
        const top = (Math.floor(Math.min(...points.map(([, py]) => py)) * scale) - 1) / scale;
        const width = (Math.ceil(Math.max(...points.map(([px]) => px)) * scale) + 1) / scale - left;
        const height = (Math.ceil(Math.max(...points.map(([, py]) => py)) * scale) + 1) / scale - top;
        let sprite: HTMLCanvasElement | undefined;
        const cut = () => {
            if (sprite) return sprite;
            const { canvas: cutSprite, context: ctx } = drawingCanvas(width * scale, height * scale);
            sprite = cutSprite;
            ctx.scale(scale, scale);
            ctx.translate(-left, -top);
            ctx.beginPath();
            for (const outline of outlines) tracePolygon(ctx, outline);
            ctx.clip();
            ctx.drawImage(canvas, -pad, 0, canvas.width / scale, canvas.height / scale);
            return sprite;
        };
        const [x, z] = tiles[0]!;
        // Full ground can leave CPU memory after upload. Detach its small cuts
        // inside the bake budget. Permanent reduced canvases can stay lazy.
        const source = scale === 1 ? cut() : cut;
        addRaster(layers, [x, z], { canvas: source, left, top, width, height });
        layers[layers.length - 1]!.depth = x + z + .02;
        if (typeof source !== "function") {
            cutBytes += source.width * source.height * 4;
            yield;
            state.groundLift = 0;
        }
    }
    state.groundLift = undefined;
    return cutBytes;
}
