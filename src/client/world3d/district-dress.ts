import { COTTAGE, GARDEN_PLOTS, Zone } from "../../domain/map";
import { Ground } from "../../domain/terrain/ground";
import { districts } from "../../domain/valley-map";
import { willowParcels } from "../../domain/willowbank";
import { ownerOf } from "./verge";

/**
 * Touches that make a district read as lived in, all derived from the district's own data (its door
 * tiles, garden plots and paths), so they follow the layout when a district grows:
 *
 * - **Trails:** bare, worn earth along the line from a door to where its people walk most.
 * - **Lanes:** each path tile belongs to the nearer of two doors. A `town` lane gets clipped borders
 *   and flowers at its edges; a `country` lane is a two-track with grass down its middle.
 * - **Gardens:** a stone edging with low flowers around the district's garden beds.
 */

type Point = readonly [number, number];
/** A worn trail from one point to another, in world tiles. */
type Trail = readonly [Point, Point];
export type LaneStyle = "town" | "country";

type Dressing = {
    /** Trails in district tiles: tile centers are at +0.5. */
    readonly trails?: () => readonly Trail[];
    /** The door whose lanes are town lanes, and the door whose lanes are country lanes, in district tiles. */
    readonly lanes?: { readonly town: Point; readonly country: Point };
    /** Which lanes get occasional runs of wooden fencing. */
    readonly fences?: "paths" | "country";
    /** Garden bed tiles that get an edging, in district tiles. */
    readonly garden?: readonly Point[];
};

/** The middle of the cottage's front step, in district tiles: the door is on the south wall. */
const cottageDoor: Point = [COTTAGE.x + COTTAGE.width / 2 - 0.5, COTTAGE.z + COTTAGE.depth - 0.4];
const mean = (points: readonly Point[]): Point => [points.reduce((s, [x]) => s + x, 0) / points.length, points.reduce((s, [, z]) => s + z, 0) / points.length];

const byZone: Readonly<Partial<Record<number, Dressing>>> = {
    [Zone.Farm]: {
        // From the door to the beds, and from the door to the farm's nearest path.
        trails: () => [[cottageDoor, mean(GARDEN_PLOTS)], [cottageDoor, nearestPath(Zone.Farm, cottageDoor)]],
        garden: GARDEN_PLOTS,
        fences: "paths",
    },
    [Zone.Willowbank]: { fences: "country", lanes: { town: willowParcels.tailor.door, country: willowParcels.cottage.door } },
};

/** The center of the path tile nearest `from` in a district, in district tiles. */
function nearestPath(zone: number, [fx, fz]: Point): Point {
    const region = districts[zone]!;
    let best: Point = [fx, fz], distance = Infinity;
    for (let z = 0; z < region.size; z++) {
        for (let x = 0; x < region.size; x++) {
            if (region.terrain.kind(x, z) !== Ground.Path) continue;
            const d = Math.hypot(x - fx, z - fz);
            if (d < distance) [best, distance] = [[x, z], d];
        }
    }
    return best;
}

/** How far a trail's worn earth reaches to each side of its line, in tiles, and the soft rim beyond it. */
const TRAIL_HALF_WIDTH = 0.2, TRAIL_RIM = 0.22;

const worldTrails = new Map<number, readonly Trail[]>();

/** The trails of a district in world tiles, on the line between tile centers. */
function trailsOf(zone: number): readonly Trail[] {
    let trails = worldTrails.get(zone);
    if (!trails) {
        const [ox, oz] = districts[zone]!.origin;
        const world = ([x, z]: Point): Point => [ox + x + 0.5, oz + z + 0.5];
        trails = (byZone[zone]?.trails?.() ?? []).map(([a, b]) => [world(a), world(b)] as const);
        worldTrails.set(zone, trails);
    }
    return trails;
}

/** The distance from (x, z) to the segment from a to b. */
function toSegment(x: number, z: number, [ax, az]: Point, [bx, bz]: Point) {
    const [dx, dz] = [bx - ax, bz - az], length = dx * dx + dz * dz;
    const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/**
 * How worn the ground is at world point (x, z), 0–1: 1 on a trail's line, easing to 0 past its rim.
 * The value depends on the point alone, so tiles that share an edge agree on it.
 */
export function trailWear(x: number, z: number) {
    const zone = ownerOf(Math.floor(x), Math.floor(z));
    if (zone === undefined) return 0;
    let wear = 0;
    for (const [a, b] of trailsOf(zone)) {
        const d = toSegment(x, z, a, b);
        if (d < TRAIL_HALF_WIDTH + TRAIL_RIM) wear = Math.max(wear, 1 - Math.max(0, d - TRAIL_HALF_WIDTH) / TRAIL_RIM);
    }
    return wear;
}

/** True when a trail passes over world tile (tx, tz) or its edges, so the tile needs a fine ground grid. */
export function trailNear(tx: number, tz: number) {
    // Half the tile's diagonal reaches its corners.
    return trailsOf(ownerOf(tx, tz) ?? -1).some(([a, b]) => toSegment(tx + 0.5, tz + 0.5, a, b) < Math.SQRT1_2 + TRAIL_HALF_WIDTH + TRAIL_RIM);
}

const laneCache = new Map<number, ReadonlyMap<string, LaneStyle>>();

/** Steps between path tiles from `from`, in district tiles. Paths, bridges and decks connect. */
function pathSteps(zone: number, [fx, fz]: Point) {
    const region = districts[zone]!;
    const steps = new Map<string, number>([[`${fx},${fz}`, 0]]);
    const queue: Point[] = [[fx, fz]];
    for (let i = 0; i < queue.length; i++) {
        const [x, z] = queue[i]!, here = steps.get(`${x},${z}`)!;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const [nx, nz] = [x + dx, z + dz], key = `${nx},${nz}`;
            const kind = region.terrain.kind(nx, nz);
            if (steps.has(key) || (kind !== Ground.Path && kind !== Ground.Bridge && kind !== Ground.Deck)) continue;
            steps.set(key, here + 1);
            queue.push([nx, nz]);
        }
    }
    return steps;
}

/** The style of each path tile of a district with lanes, keyed by district tile `x,z`: the style of the nearer door. */
function lanesOf(zone: number): ReadonlyMap<string, LaneStyle> {
    let lanes = laneCache.get(zone);
    if (lanes) return lanes;
    const doors = byZone[zone]?.lanes;
    const styles = new Map<string, LaneStyle>();
    if (doors) {
        const town = pathSteps(zone, doors.town), country = pathSteps(zone, doors.country);
        for (const [key, steps] of town) styles.set(key, steps <= (country.get(key) ?? Infinity) ? "town" : "country");
        for (const key of country.keys()) if (!styles.has(key)) styles.set(key, "country");
    }
    laneCache.set(zone, lanes = styles);
    return lanes;
}

/** The lane style of a path tile at world tile (wx, wz), or undefined where a district has no lanes. */
export function laneStyle(zone: number, wx: number, wz: number): LaneStyle | undefined {
    const [ox, oz] = districts[zone]?.origin ?? [0, 0];
    return lanesOf(zone).get(`${wx - ox},${wz - oz}`);
}

/** Whether a path tile may carry a fence along its edge. */
export function fencedLane(zone: number, wx: number, wz: number) {
    const fences = byZone[zone]?.fences;
    return fences === "paths" || (fences === "country" && laneStyle(zone, wx, wz) === "country");
}

/** The garden bed tiles of a district, in district tiles. */
export function gardenBeds(zone: number): readonly Point[] {
    return byZone[zone]?.garden ?? [];
}
