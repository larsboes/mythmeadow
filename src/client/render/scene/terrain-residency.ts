/** Nominal RGBA storage of a raster; Safari's process and GPU memory can differ. */
export function rasterBytes({ width, height }: { width: number; height: number }) {
    return width * height * 4;
}

/**
 * Districts to drop, oldest first, until the rest fit `budget`. `entries` run from least to most
 * recently used. Districts in `keep` (visible, warming next, or just finished) are never dropped,
 * so the cache may exceed the budget while they are on screen.
 */
export function terrainEvictions(
    entries: readonly (readonly [district: number, bytes: number])[],
    keep: ReadonlySet<number>,
    budget: number,
): number[] {
    let bytes = entries.reduce((sum, [, size]) => sum + size, 0);
    const evicted: number[] = [];
    for (const [district, size] of entries) {
        if (bytes <= budget) break;
        if (keep.has(district)) continue;
        bytes -= size;
        evicted.push(district);
    }
    return evicted;
}
