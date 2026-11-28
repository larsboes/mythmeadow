import { districts } from "../../../domain/valley-map";
import type { TerrainChunk } from "./gpu-terrain";
import { groundHeight, projectWorld, type Draw, type SceneState } from "./projection";
import { worldRaster, type TerrainLayer } from "./scenery";

export type SceneChunk = TerrainChunk & { layers: Draw[]; pad: number };

/** Place a district raster and its scenery in world coordinates for either renderer. */
export function createSceneChunk(state: SceneState, district: number, canvas: HTMLCanvasElement,
    layers: TerrainLayer[], { x, y, pad }: { x: number; y: number; pad: number }): SceneChunk {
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
    return { district, canvas, x, y, pad, layers: layers.map(worldLayer) };
}
