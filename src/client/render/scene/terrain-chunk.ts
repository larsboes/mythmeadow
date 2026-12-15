import { districts } from "../../../domain/valley-map";
import { groundHeight, projectWorld, type Draw, type SceneState } from "./projection";
import { worldRaster, type TerrainLayer } from "./scenery";
import { cropTerrainCoverage, terrainFilterGuard } from "./terrain-coverage";

/** A district image whose world extent is its raster size divided by `scale`. */
export type TerrainChunk = { district: number; canvas: HTMLCanvasElement; x: number; y: number; scale: number };
export type SceneChunk = TerrainChunk & { layers: Draw[]; coverage?: Uint16Array; cutBytes?: number };

/** Crop in source texels against both the view and real alpha coverage, then use the same world transform. */
export function paintVisibleTerrain(ctx: CanvasRenderingContext2D, chunk: SceneChunk,
    cameraX: number, cameraY: number, halfWidth: number, halfHeight: number) {
    const { canvas, x, y, scale, coverage } = chunk;
    const guard = terrainFilterGuard;
    const view = {
        left: Math.max(0, Math.floor((cameraX - halfWidth - x) * scale) - guard),
        top: Math.max(0, Math.floor((cameraY - halfHeight - y) * scale) - guard),
        right: Math.min(canvas.width, Math.ceil((cameraX + halfWidth - x) * scale) + guard),
        bottom: Math.min(canvas.height, Math.ceil((cameraY + halfHeight - y) * scale) + guard),
    };
    if (view.right <= view.left || view.bottom <= view.top) return { painted: false, clippedTexels: 0 };
    const area = (view.right - view.left) * (view.bottom - view.top);
    const crop = coverage ? cropTerrainCoverage(view, coverage) : view;
    if (!crop) return { painted: false, clippedTexels: area };
    const { left, top, right, bottom } = crop;
    ctx.drawImage(canvas, left, top, right - left, bottom - top,
        x + left / scale, y + top / scale, (right - left) / scale, (bottom - top) / scale);
    return { painted: true, clippedTexels: area - (right - left) * (bottom - top) };
}

/** Place a district raster and its scenery in world coordinates for either renderer. */
export function createSceneChunk(state: SceneState, district: number, canvas: HTMLCanvasElement,
    layers: TerrainLayer[], { x, y, pad }: { x: number; y: number; pad: number }, scale: number): SceneChunk {
    const [baseX, baseZ] = districts[district]!.origin;
    const worldLayer = (layer: TerrainLayer): Draw => {
        const position = {
            depth: layer.depth + baseX + baseZ,
            order: 1,
            anchor: projectWorld(baseX + layer.tile[0], baseZ + layer.tile[1], groundHeight(district, ...layer.tile)),
        };
        if ("sprite" in layer) {
            const treeKey = layer.treeId !== undefined ? (district << 12) | layer.treeId : undefined;
            const fadeDepth = layer.foliage ? position.depth : undefined;
            return { ...position, treeKey, ...worldRaster(state, layer, x + pad, y, fadeDepth) };
        }
        return {
            ...position,
            atlasCache: { key: layer, revision: layer.revision },
            paint: () => {
                state.zone = district;
                state.localProjection = true;
                state.groundLift = groundHeight(district, ...layer.tile);
                state.context.save();
                state.context.translate(x + pad, y);
                try { layer.paint(); }
                finally {
                    state.context.restore();
                    state.localProjection = false;
                    state.groundLift = undefined;
                }
            },
        };
    };
    return { district, canvas, x, y, scale, layers: layers.map(worldLayer) };
}
