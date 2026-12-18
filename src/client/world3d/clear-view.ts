import { Zone } from "../../domain/map";
import { SPAWN_TILES } from "../../domain/regions/home-farm";
import { districts } from "../../domain/valley-map";
import { DetailKind, type DetailInstance } from "./detail-kinds";
import { playerOrbit, qualityTiers } from "./quality";

/**
 * The first view at a district shows the player and the ground ahead. A tall crown between the
 * default camera and a place where a player appears would fill that foreground, so
 * `clearArrivalForeground` takes wild trees out of it. Authored trees stay: players can fell them.
 */

/** The widest screen the first view is tuned for, width over height. A wider screen sees past the cone's sides. */
export const WIDEST_ASPECT = 16 / 9;
/** A crown reaches this far from its trunk, in tiles, so a trunk beside the view still keeps its crown out. */
export const CROWN_REACH = 1.1;

/** Tops of a tree. A trunk goes with the top that stands at its point. */
export const treeTops: ReadonlySet<DetailKind> = new Set([DetailKind.TreeCrown, DetailKind.Pine, DetailKind.SnowPine, DetailKind.Willow, DetailKind.Orchard]);

/** Tiles where a player appears besides the district's arrival tile, in district tiles. */
const spawnTiles: Readonly<Partial<Record<number, readonly (readonly [number, number])[]>>> = { [Zone.Farm]: SPAWN_TILES };

type Point = readonly [number, number, number];

/** The default view's shape: the camera's ground offset from the player, its height above the feet, and the frustum's slopes. */
function defaultView() {
    const { yaw, pitch, distance } = playerOrbit;
    const fov = Math.max(...Object.values(qualityTiers).map((tier) => tier.fov)) * Math.PI / 180;
    return {
        reach: distance * Math.cos(pitch),
        heading: [Math.sin(yaw), Math.cos(yaw)] as const,
        // The orbit target sits a little above the feet. Measuring from the feet keeps the test on the side of clearing more.
        height: distance * Math.sin(pitch),
        pitch,
        /** The steepest line of sight below the horizon: the bottom edge of the screen. */
        steepest: Math.tan(pitch + fov / 2),
        side: Math.tan(fov / 2) * WIDEST_ASPECT,
    };
}

/**
 * True when a crown at ground point (x, z), with its top at height `top`, shows in the default view
 * between the camera and a player whose feet stand at `feet`. `margin` widens the crown sideways.
 */
export function inForeground(feet: Point, x: number, top: number, z: number, margin = CROWN_REACH) {
    const { reach, heading: [hx, hz], height, pitch, steepest, side } = defaultView();
    const dx = x - feet[0], dz = z - feet[2];
    const along = dx * hx + dz * hz;
    const gap = reach - along, drop = height - (top - feet[1]);
    // Behind the player is the view ahead; behind the camera is out of view.
    if (along < -margin || gap <= 0) return false;
    if (drop > 0 && drop / gap > steepest) return false;
    const depth = gap * Math.cos(pitch) + drop * Math.sin(pitch);
    return Math.abs(dx * hz - dz * hx) - margin < Math.max(0, depth) * side;
}

/**
 * Feet points where a player appears: each district's arrival tile and spawn tiles, at their tile
 * centers in world space. A view near a border can reach into the next district, so every district counts.
 */
export function arrivalFeet(height: (x: number, z: number) => number): Point[] {
    return districts.flatMap(({ origin: [ox, oz], arrival }, zone) => [arrival, ...spawnTiles[zone] ?? []].map(([x, z]) => {
        const wx = ox + x + 0.5, wz = oz + z + 0.5;
        return [wx, height(wx, wz), wz] as const;
    }));
}

/** Drop each wild tree whose top shows in the foreground of any of `feet`, with its trunk. */
export function clearArrivalForeground(pieces: DetailInstance[], feet: readonly Point[]) {
    const cleared = new Set<string>();
    for (const { kind, x, y, z, scale, tree } of pieces) {
        if (tree !== undefined || !treeTops.has(kind)) continue;
        if (feet.some((at) => inForeground(at, x, y + scale[1] / 2, z))) cleared.add(`${x},${z}`);
    }
    if (!cleared.size) return pieces;
    return pieces.filter(({ kind, x, z, tree }) => tree !== undefined || !(kind === DetailKind.TreeTrunk || treeTops.has(kind)) || !cleared.has(`${x},${z}`));
}
