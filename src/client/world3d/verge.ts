import { Ground } from "../../domain/terrain/ground";
import { sampleWorldTile } from "../../domain/terrain/world-chunks";
import { districts } from "../../domain/valley-map";
import type { TileSampler } from "./terrain-mesh";

/**
 * How many tiles of forest surround every district. The 2D view paints woodland into the gaps between
 * districts; here the same ground exists as real tiles, so the world never ends at a bare cliff.
 */
export const VERGE = 4;

/** How many tiles past the verge a district draws far canopy, so the forest fades into the lowland. */
export const CANOPY = 11;

type VergeTile = { readonly zone: number; readonly kind: typeof Ground.Thicket; readonly level: number };
type Nearest = VergeTile & { readonly distance: number };

const cache = new Map<number, Nearest | null>();

/** The district nearest to a world tile outside every district, within `VERGE + CANOPY` tiles. */
export function nearestDistrict(wx: number, wz: number): Nearest | undefined {
    const key = (wx + 4096) * 8192 + (wz + 4096);
    const known = cache.get(key);
    if (known !== undefined) return known ?? undefined;
    let best: Nearest | undefined, nearest = VERGE + CANOPY + 1;
    for (const [zone, { origin: [ox, oz], size, terrain }] of districts.entries()) {
        const bx = Math.min(Math.max(wx, ox), ox + size - 1), bz = Math.min(Math.max(wz, oz), oz + size - 1);
        const distance = Math.max(Math.abs(wx - bx), Math.abs(wz - bz));
        if (distance >= nearest || terrain.kind(bx - ox, bz - oz) === undefined) continue;
        nearest = distance;
        best = { zone, kind: Ground.Thicket, level: terrain.level(bx - ox, bz - oz), distance };
    }
    // A tile inside a district is that district's own ground, not forest around it.
    if (best?.distance === 0) best = undefined;
    cache.set(key, best ?? null);
    return best;
}

/**
 * The forest tile outside every district at a world tile, or undefined farther out than `VERGE`. It
 * belongs to the nearest district and continues the level of that district's closest border tile.
 */
export function vergeTile(wx: number, wz: number): VergeTile | undefined {
    const near = nearestDistrict(wx, wz);
    return near && near.distance <= VERGE ? near : undefined;
}

/** Ground lookups across every district and its verge, so walls and blends see across a border. */
export const worldSampler: TileSampler = (wx, wz) => sampleWorldTile(districts, wx, wz) ?? vergeTile(wx, wz);

/** The district that draws a world tile: the one it lies in, or the one whose verge it is. */
export function ownerOf(wx: number, wz: number) {
    return (sampleWorldTile(districts, wx, wz) ?? vergeTile(wx, wz))?.zone;
}
