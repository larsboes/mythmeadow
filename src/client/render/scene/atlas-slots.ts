/**
 * Pack retained sprites into square texture-array layers. Each layer holds cells of one size, so a
 * small sprite does not take a whole layer. Cells and whole layers are reused least recently used
 * first. A cell used in the current frame is never reused in that frame.
 */
export type AtlasCellSlot = { layer: number; x: number; y: number };
type Cell = AtlasCellSlot & { key: object; lastUsed: number };
type Layer = { cell: number; cells: (Cell | undefined)[]; lastUsed: number };

export function createAtlasSlots(layerSize: number, layerCount: number, cellSizes: readonly number[]) {
    const sizes = [...cellSizes].sort((a, b) => a - b);
    if (sizes.at(-1) !== layerSize || sizes.some((size) => layerSize % size)) {
        throw new Error("Atlas cell sizes must divide the layer size, and the largest must fill a layer.");
    }
    const layers: Layer[] = [];
    const cells = new WeakMap<object, Cell>();
    let frame = 0;

    function place(layer: number, index: number, key: object, cell: number): Cell {
        const perRow = layerSize / cell;
        const entry = { key, layer, x: (index % perRow) * cell, y: Math.floor(index / perRow) * cell, lastUsed: frame };
        layers[layer]!.cells[index] = entry;
        layers[layer]!.lastUsed = frame;
        cells.set(key, entry);
        return entry;
    }

    function claimLayer(layer: number, cell: number) {
        for (const entry of layers[layer]?.cells ?? []) if (entry) cells.delete(entry.key);
        layers[layer] = { cell, cells: new Array((layerSize / cell) ** 2), lastUsed: frame };
    }

    /** Oldest cell of this size not used in this frame. */
    function oldestCell(cell: number) {
        let oldest: Cell | undefined;
        for (const layer of layers) {
            if (layer.cell !== cell) continue;
            for (const entry of layer.cells) {
                if (entry && entry.lastUsed < frame && (!oldest || entry.lastUsed < oldest.lastUsed)) oldest = entry;
            }
        }
        return oldest;
    }

    /** Oldest layer of another size whose cells were all unused in this frame. */
    function oldestLayer(cell: number) {
        let oldest: number | undefined;
        for (const [index, layer] of layers.entries()) {
            if (layer.cell === cell || layer.lastUsed >= frame) continue;
            if (oldest === undefined || layer.lastUsed < layers[oldest]!.lastUsed) oldest = index;
        }
        return oldest;
    }

    const result = ({ layer, x, y }: Cell, upload: boolean, evicted: boolean) => ({ layer, x, y, upload, evicted });

    /** The smallest cell that holds a sprite of this size, or undefined if it exceeds a layer. */
    function cellFor(width: number, height: number) {
        const side = Math.max(width, height);
        return sizes.find((size) => side <= size);
    }

    return {
        /** Start a frame. Cells used from now on are protected until the next frame. */
        nextFrame() { frame++; },
        cellFor,
        /**
         * The cell holding `key`. `upload` is true when the caller must write the pixels there.
         * Undefined when every candidate was used in this frame.
         */
        claim(key: object, width: number, height: number): (AtlasCellSlot & { upload: boolean; evicted: boolean }) | undefined {
            const cell = cellFor(width, height);
            if (cell === undefined) throw new Error("Sprite exceeds the atlas layer.");
            const existing = cells.get(key);
            if (existing && layers[existing.layer]!.cell >= cell) {
                existing.lastUsed = frame;
                layers[existing.layer]!.lastUsed = frame;
                return result(existing, false, false);
            }
            if (existing) {
                // The source grew past its cell. Release it and place it again.
                layers[existing.layer]!.cells[layers[existing.layer]!.cells.indexOf(existing)] = undefined;
                cells.delete(key);
            }
            for (const [index, layer] of layers.entries()) {
                if (layer.cell !== cell) continue;
                const free = layer.cells.findIndex((entry) => !entry);
                if (free >= 0) return result(place(index, free, key, cell), true, false);
            }
            if (layers.length < layerCount) {
                layers.push({ cell, cells: [], lastUsed: frame });
                claimLayer(layers.length - 1, cell);
                return result(place(layers.length - 1, 0, key, cell), true, false);
            }
            const reuseCell = oldestCell(cell);
            const reuseLayer = oldestLayer(cell);
            if (reuseLayer !== undefined && (!reuseCell || layers[reuseLayer]!.lastUsed < reuseCell.lastUsed)) {
                claimLayer(reuseLayer, cell);
                return result(place(reuseLayer, 0, key, cell), true, true);
            }
            if (!reuseCell) return undefined;
            cells.delete(reuseCell.key);
            const layer = layers[reuseCell.layer]!;
            return result(place(reuseCell.layer, layer.cells.indexOf(reuseCell), key, cell), true, true);
        },
        /** Layers assigned so far, and cells in use, for `?perf=1`. */
        usage() {
            let used = 0;
            for (const layer of layers) for (const entry of layer.cells) if (entry) used++;
            return { layers: layers.length, cells: used };
        },
    };
}
