import type { RasterContext } from "../sprite-pixels";
import type { Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { districts, districtTile, worldTile } from "../../../domain/valley-map";
import { LEVEL_HEIGHT, projectTile, SY, type Point, type Projector } from "./projection";

/** Terrace geometry: levels across seams, stairs, visible face drops, and column outlines. */

/** Level of any world tile next to a district tile; the void beyond the valley is level 0. */
export function levelAt(zone: number, x: number, z: number) {
    const region = districts[zone]!;
    if (region.terrain.inside(x, z)) return region.terrain.level(x, z);
    const other = districtTile(...worldTile(zone, x, z));
    return other ? districts[other.zone]!.terrain.level(other.x, other.z) : 0;
}

/** The neighbor a stairs tile climbs toward, or undefined for a lone landing. */
export function stairsAscent(zone: number, x: number, z: number): Tile | undefined {
    const { terrain } = districts[zone]!;
    if (terrain.kind(x, z) !== Ground.Stairs) return;
    const level = terrain.level(x, z);
    const ups = ([[0, -1], [-1, 0], [1, 0], [0, 1]] as const).filter(([dx, dz]) => levelAt(zone, x + dx, z + dz) === level + 1);
    return ups[0];
}

/** Levels a tile's south and east faces drop, in that order. Stairs climbing into a face hide it. */
export function faceDrops(zone: number, x: number, z: number): [south: number, east: number] {
    const level = districts[zone]!.terrain.level(x, z);
    const drop = (dx: number, dz: number) => {
        const below = levelAt(zone, x + dx, z + dz);
        if (below >= level) return 0;
        const ascent = below === level - 1 && districts[zone]!.terrain.inside(x + dx, z + dz)
            ? stairsAscent(zone, x + dx, z + dz) : undefined;
        return ascent && ascent[0] === -dx && ascent[1] === -dz ? 0 : level - below;
    };
    return [drop(0, 1), drop(1, 0)];
}

/** Screen outline of a tile's lifted top and its visible faces, in baked-canvas coordinates. */
function columnOutline(state: Projector, x: number, z: number, top: number, [south, east]: [number, number]): Point[] {
    const at = (px: number, pz: number, level: number) => projectTile(state, px, pz, level * LEVEL_HEIGHT);
    return [
        at(x, z, top), at(x + 1, z, top), at(x + 1, z, top - east), at(x + 1, z + 1, top - east),
        at(x + 1, z + 1, top - south), at(x, z + 1, top - south), at(x, z + 1, top),
    ];
}

function stairsTop(zone: number, x: number, z: number) {
    return districts[zone]!.terrain.level(x, z) + (stairsAscent(zone, x, z) ? 1 : 0);
}

/** A column's outline; with `rise`, stairs include the steps climbing to the next level. */
export function outlineOf(state: Projector, x: number, z: number, rise = false) {
    const base = districts[state.zone]!.terrain.level(x, z);
    const top = rise ? stairsTop(state.zone, x, z) : base;
    const [south, east] = faceDrops(state.zone, x, z);
    return columnOutline(state, x, z, top, [south + top - base, east + top - base]);
}

export function tracePolygon(ctx: RasterContext, points: readonly Point[]) {
    ctx.moveTo(...points[0]!);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
}

/** Whether a raised tile can hide something lower that stands behind it on screen. */
export function hidesGround(zone: number, x: number, z: number) {
    const top = stairsTop(zone, x, z);
    if (top === 0) return false;
    const reach = Math.ceil(top * LEVEL_HEIGHT / (2 * SY)) + 1;
    for (let i = 0; i <= reach; i++) for (let j = 0; j <= reach; j++) {
        if ((i || j) && levelAt(zone, x - i, z - j) < top) return true;
    }
    return false;
}
