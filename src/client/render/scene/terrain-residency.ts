const MiB = 1024 ** 2;

/** Target for completed Canvas terrain; visible and upcoming chunks may temporarily exceed it. */
export const terrainBudget = 48 * MiB;

export function rasterBytes({ width, height }: { width: number; height: number }) {
    return width * height * 4;
}

/** Drop oldest unprotected entries until under budget. Input order is least to most recently used. */
export function terrainEvictions(
    entries: readonly (readonly [district: number, bytes: number])[],
    keep: ReadonlySet<number>,
    budget = terrainBudget,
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
