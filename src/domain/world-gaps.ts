import { regions } from "./map";

/**
 * World tiles that no district owns but that districts bound in all four axis directions. Square
 * districts cannot tile every shape, so a gap can open between them. A gap is inside the valley,
 * not at its end, so it shows forest instead of the cloud sea. Nothing in a gap is walkable.
 */
function findEnclosedGaps() {
    const xs = regions.flatMap(({ origin: [x], size }) => [x, x + size]);
    const zs = regions.flatMap(({ origin: [, z], size }) => [z, z + size]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const width = x1 - x0, depth = z1 - z0;
    const owned = new Uint8Array(width * depth);
    for (const { origin: [ox, oz], size } of regions) {
        for (let z = oz; z < oz + size; z++) owned.fill(1, (z - z0) * width + ox - x0, (z - z0) * width + ox - x0 + size);
    }
    const at = (x: number, z: number) => owned[z * width + x] === 1;
    const gaps = new Set<string>();
    for (let z = 0; z < depth; z++) {
        for (let x = 0; x < width; x++) {
            if (at(x, z)) continue;
            const row = (from: number, to: number) => { for (let i = from; i < to; i++) if (at(i, z)) return true; return false; };
            const column = (from: number, to: number) => { for (let i = from; i < to; i++) if (at(x, i)) return true; return false; };
            if (row(0, x) && row(x + 1, width) && column(0, z) && column(z + 1, depth)) gaps.add(`${x + x0},${z + z0}`);
        }
    }
    return gaps;
}

const gaps = findEnclosedGaps();

/** Whether a world tile lies in a gap between districts rather than beyond the valley. */
export const isEnclosedGap = (x: number, z: number) => gaps.has(`${x},${z}`);

/** Every enclosed gap tile as `[x, z]` world coordinates, for tests and reports. */
export const enclosedGapTiles = () => [...gaps].map((key) => key.split(",").map(Number) as [number, number]);
