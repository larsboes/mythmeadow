import { districts } from "../../../domain/valley-map";
import { groundHeight, projectWorld, type Draw, type SceneState } from "./projection";
import { worldRaster, type TerrainLayer } from "./scenery";

/** A district image whose world extent is its raster size divided by `scale`. */
export type TerrainChunk = { district: number; canvas: HTMLCanvasElement; x: number; y: number; scale: number };
export type SceneChunk = TerrainChunk & { layers: Draw[] };

/** Crop in source texels, but composite at the same world size at either tier. */
export function paintVisibleTerrain(ctx: CanvasRenderingContext2D, chunk: TerrainChunk,
    cameraX: number, cameraY: number, halfWidth: number, halfHeight: number) {
    const { canvas, x, y, scale } = chunk;
    const left = Math.max(0, Math.floor((cameraX - halfWidth - x) * scale) - 2);
    const top = Math.max(0, Math.floor((cameraY - halfHeight - y) * scale) - 2);
    const right = Math.min(canvas.width, Math.ceil((cameraX + halfWidth - x) * scale) + 2);
    const bottom = Math.min(canvas.height, Math.ceil((cameraY + halfHeight - y) * scale) + 2);
    if (right <= left || bottom <= top) return false;
    ctx.drawImage(canvas, left, top, right - left, bottom - top,
        x + left / scale, y + top / scale, (right - left) / scale, (bottom - top) / scale);
    return true;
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
            return { ...position, treeKey, ...worldRaster(state, layer, x + pad, y) };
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
