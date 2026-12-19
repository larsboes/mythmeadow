import { CANOPY, VERGE } from "./verge";

/**
 * The kinds of placed detail and their limits. The generators live in `detail.ts` and
 * `detail-tiles.ts`; the shapes in `detail-shapes.ts`. Append a kind: never reuse an index.
 */
export const DetailKind = {
    TreeTrunk: 0, TreeCrown: 1, Bush: 2, Boulder: 3, Tuft: 4, Flower: 5, Cobble: 6, Reed: 7, Log: 8, Stump: 9, Fern: 10,
    Ledge: 11, Plank: 12, Rail: 13, LilyPad: 14, Canopy: 15, Pine: 16, SnowPine: 17, Paver: 18,
    TallGrass: 19, Shrub: 20, Fall: 21, Foam: 22, Willow: 23, Orchard: 24, Fence: 25,
} as const;
export type DetailKind = typeof DetailKind[keyof typeof DetailKind];

export type DetailInstance = {
    readonly kind: DetailKind;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Non-uniform scale in world units. */
    readonly scale: readonly [number, number, number];
    readonly yaw: number;
    /** Picks a color or shape variant for kinds that have several. */
    readonly variant: number;
    /** The index in `region.trees` for a trunk or crown, so a felled tree can leave the scene. */
    readonly tree?: number;
};

/**
 * Low pieces a walker would wade through. None stands with its middle on a route tile (path, stairs,
 * bridge or deck) or on a district's arrival tile, whichever rule places it. Trees are not listed: a
 * tree's trunk and top come as a pair, so the tree rules keep off routes themselves.
 */
export const groundClutter: ReadonlySet<DetailKind> = new Set([
    DetailKind.Bush, DetailKind.Boulder, DetailKind.Log, DetailKind.Stump, DetailKind.Fern, DetailKind.Ledge,
    DetailKind.Reed, DetailKind.TallGrass, DetailKind.Shrub, DetailKind.Fence,
]);

/** Place one piece. `lift` raises it above the ground under (x, z); `tree` names the tree it belongs to. */
export type Emit = (kind: DetailKind, x: number, z: number, scale: readonly [number, number, number], yaw?: number, variant?: number, lift?: number, tree?: number) => void;

/**
 * Where a kind grows, for its limit: on the district's own tiles, or anywhere in the dressed area,
 * which adds the forest verge and the far canopy around the district.
 */
type Spread = "district" | "dressed";

/**
 * The most instances of each kind per tile, over the area where the kind grows. A rule stops at its
 * kind's limit (`detailLimit`), so a dense map never turns into a slow frame. Limits grow with a
 * district's area, so a larger district keeps its density. The unit test checks every district.
 */
export const detailBudget: Readonly<Record<DetailKind, { readonly perTile: number; readonly over: Spread }>> = {
    [DetailKind.TreeTrunk]: { perTile: 0.4, over: "dressed" }, [DetailKind.TreeCrown]: { perTile: 0.3, over: "dressed" },
    [DetailKind.Canopy]: { perTile: 0.3, over: "dressed" }, [DetailKind.Pine]: { perTile: 0.3, over: "dressed" },
    [DetailKind.SnowPine]: { perTile: 0.3, over: "dressed" }, [DetailKind.Bush]: { perTile: 1, over: "district" },
    [DetailKind.Boulder]: { perTile: 0.8, over: "district" }, [DetailKind.Tuft]: { perTile: 2.5, over: "district" },
    [DetailKind.Flower]: { perTile: 1.2, over: "district" }, [DetailKind.Cobble]: { perTile: 1, over: "district" },
    [DetailKind.Reed]: { perTile: 0.4, over: "district" }, [DetailKind.Log]: { perTile: 0.05, over: "district" },
    [DetailKind.Stump]: { perTile: 0.05, over: "district" }, [DetailKind.Fern]: { perTile: 0.8, over: "district" },
    [DetailKind.Ledge]: { perTile: 0.5, over: "district" }, [DetailKind.Plank]: { perTile: 0.6, over: "district" },
    [DetailKind.Rail]: { perTile: 0.5, over: "district" }, [DetailKind.LilyPad]: { perTile: 0.3, over: "district" },
    [DetailKind.Paver]: { perTile: 0.5, over: "district" }, [DetailKind.TallGrass]: { perTile: 0.6, over: "district" },
    [DetailKind.Shrub]: { perTile: 0.15, over: "district" }, [DetailKind.Fall]: { perTile: 0.03, over: "district" },
    [DetailKind.Foam]: { perTile: 0.03, over: "district" }, [DetailKind.Willow]: { perTile: 0.2, over: "district" },
    [DetailKind.Orchard]: { perTile: 0.2, over: "district" }, [DetailKind.Fence]: { perTile: 0.05, over: "district" },
};

/** Tiles in the area where a kind grows, for a district `size` tiles on a side. */
function spreadArea(over: Spread, size: number) {
    return over === "district" ? size * size : (size + 2 * (VERGE + CANOPY)) ** 2;
}

/** The most instances of `kind` one district of `size` tiles on a side may place. */
export function detailLimit(kind: DetailKind, size: number) {
    const { perTile, over } = detailBudget[kind];
    return Math.ceil(perTile * spreadArea(over, size));
}

/** A stable value in [0, 1) for one tile, seed and rule. */
export function hash01(seed: number, x: number, z: number, salt: number) {
    let h = (seed ^ Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(z + 0x7f4a, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
