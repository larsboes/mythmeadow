import type { Tile } from "../../../domain/map";
import { districts } from "../../../domain/valley-map";
import type { RasterContext } from "../sprite-pixels";
import { LEVEL_HEIGHT, type Projector } from "./projection";
import { paintBackRims, paintFaces, paintFallFoam, paintFootShadows, paintSnow, type Rock } from "./terrace-art";
import { outlineOf, tracePolygon } from "./terrace-geometry";

/** One painted height band, or a single ungrouped pass for flat districts. */
export type TerraceLevel = { level: number; lift: number; columns?: Tile[] };

/** Active terrace levels from lowest to highest; a flat district needs no column geometry. */
export function* terraceLevels(zone: number): Generator<TerraceLevel> {
    const { terrain, size } = districts[zone]!;
    if (terrain.maxLevel === 0) {
        yield { level: 0, lift: 0 };
        return;
    }
    const columns = Array.from({ length: terrain.maxLevel + 1 }, (): Tile[] => []);
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
        columns[terrain.level(x, z)]!.push([x, z]);
    }
    for (const [level, tiles] of columns.entries()) {
        if (tiles.length) yield { level, lift: level * LEVEL_HEIGHT, columns: tiles };
    }
}

/** Raised ground, scenery, and overlays share a clip to the full column outline. */
export function clipTerrace(ctx: RasterContext, state: Projector, { level, columns }: TerraceLevel) {
    if (!level || !columns) return;
    state.groundLift = 0;
    ctx.beginPath();
    for (const [x, z] of columns) tracePolygon(ctx, outlineOf(state, x, z));
    ctx.clip();
}

/** Paint the art that sits over a level's ground and ground-baked scenery. */
export function paintTerraceOverlay(ctx: RasterContext, state: Projector, { level, lift, columns }: TerraceLevel, rock: Rock) {
    if (!columns) return;
    state.groundLift = lift;
    if (level >= (rock.snowline ?? Infinity)) paintSnow(ctx, state, columns, level - rock.snowline! + 1);
    paintFootShadows(ctx, state, level);
    paintFallFoam(ctx, state, level);
    if (level > 0) paintBackRims(ctx, state, columns, level);
    state.groundLift = 0;
    for (const [x, z] of columns) paintFaces(ctx, state, x, z, rock);
}
