import { districts } from "../../../domain/valley-map";
import { districtCanvasSize, projectWorld, SX, SY, type Point, type Projector } from "./projection";
import { outlineOf } from "./terrace-geometry";
import type { TerraceLevel } from "./terrace-pass";

/** Integer crop in district-local projection coordinates, before canvas padding. */
type RasterBounds = { x: number; y: number; width: number; height: number };

// Covers foam and snow ellipses, cliff lips and antialiasing beyond the column outline.
const terraceBleed = 24;
// The unclipped base ground includes the open sea, cloud banks and underside (paintWorldEdge).
const fringeBleed: Point = [6 * SX, 8 * SY];

/** Keep the full flat raster, but limit terraced passes to the pixels their art can reach. */
export function terraceRasterBounds(zone: number, { level, columns }: TerraceLevel) {
    const { size } = districts[zone]!;
    const { pad, width, height } = districtCanvasSize(size);
    const full: RasterBounds = { x: -pad, y: 0, width, height };
    if (!columns) return { ground: full };

    function crop(left: number, top: number, right: number, bottom: number, [dx, dy]: Point): RasterBounds {
        const x = Math.max(full.x, Math.floor(left - dx));
        const y = Math.max(full.y, Math.floor(top - dy));
        return {
            x, y,
            width: Math.min(full.x + full.width, Math.ceil(right + dx)) - x,
            height: Math.min(full.y + full.height, Math.ceil(bottom + dy)) - y,
        };
    }

    const local: Projector = { zone, localProjection: true };
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const tile of columns) for (const [x, y] of outlineOf(local, ...tile)) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
    }
    const overlay = crop(left, top, right, bottom, [terraceBleed, terraceBleed]);
    // Level 0 has no clip: the entire district diamond, not just its level-0 columns, paints.
    const ground = level > 0 ? overlay : crop(
        projectWorld(0, size)[0], projectWorld(0, 0)[1],
        projectWorld(size, 0)[0], projectWorld(size, size)[1], fringeBleed,
    );
    return { ground, overlay };
}
