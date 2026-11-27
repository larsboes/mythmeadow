import type { Draw, Point } from "./projection";
import type { SceneChunk } from "./terrain-cache";

const cellSize = 128;
export const layerPadX = 100;
export const layerPadY = 155;
const depthOrder = (a: Draw, b: Draw) => a.depth - b.depth || (a.order ?? 0) - (b.order ?? 0);

export function createVisibleLayers() {
    let cell: Point | undefined;
    let lastHalfWidth = 0;
    let lastHalfHeight = 0;
    let lastChunks: readonly SceneChunk[] = [];
    let layers: Draw[] = [];

    return (chunks: readonly SceneChunk[], x: number, y: number, halfWidth: number, halfHeight: number) => {
        const column = Math.floor(x / cellSize);
        const row = Math.floor(y / cellSize);
        if (cell?.[0] === column && cell[1] === row && lastHalfWidth === halfWidth && lastHalfHeight === halfHeight &&
            chunks.length === lastChunks.length && chunks.every((chunk, i) => chunk === lastChunks[i])) return layers;
        cell = [column, row];
        lastHalfWidth = halfWidth;
        lastHalfHeight = halfHeight;
        lastChunks = chunks;
        const left = column * cellSize - halfWidth - layerPadX;
        const top = row * cellSize - halfHeight - layerPadY;
        const right = left + cellSize + 2 * (halfWidth + layerPadX);
        const bottom = top + cellSize + 2 * (halfHeight + layerPadY);
        layers = chunks.flatMap(({ layers }) => layers.filter(({ anchor: [x, y] }) =>
            x >= left && x <= right && y >= top && y <= bottom)).sort(depthOrder);
        return layers;
    };
}

export function mergeVisibleLayers(staticLayers: readonly Draw[], actors: Draw[], visible: (anchor: Point) => boolean) {
    actors.sort(depthOrder);
    const sorted: Draw[] = [];
    let index = 0;
    for (const layer of staticLayers) {
        if (!visible(layer.anchor)) continue;
        while (index < actors.length && depthOrder(actors[index]!, layer) < 0) sorted.push(actors[index++]!);
        sorted.push(layer);
    }
    while (index < actors.length) sorted.push(actors[index++]!);
    return sorted;
}
