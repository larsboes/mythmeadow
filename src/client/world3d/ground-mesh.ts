import { Ground } from "../../domain/terrain/ground";
import { groundTones, waterTones } from "./ground-tones";
import { trailNear, trailWear } from "./district-dress";
import { FLOATS_PER_VERTEX, isSink, LEVEL_RISE, type Owns, stairClimb, type SurfaceMesh, tileCorners, type TileSampler, WATER_BED, WATER_DROP } from "./terrain-mesh";

/** Grid cells per tile edge on the ground. Each tile costs `(GROUND_STEPS + 1)²` vertices. */
export const GROUND_STEPS = 3;
/**
 * Grid cells per tile edge on a tile at the water, so a bank curves instead of bending at every third
 * of a tile. A multiple of `GROUND_STEPS`: the carve ends inside these tiles, so the coarser grid
 * beside them meets flat ground and leaves no crack.
 */
export const SHORE_STEPS = 6;
/** Tiles whose center lies within this distance blend into a ground point. Keep it at 1 or less. */
const BLEND_RADIUS = 1;
/** Weight exponent. Higher gives crisper, still rounded, edges between ground kinds. */
const EDGE_SHARPNESS = 8;
/** How much darker the ground is along the edge of a path, 0–1. */
const PATH_RIM = 0.31;
/** How far a worn trail turns the ground to path earth at its middle, 0–1. */
const TRAIL_EARTH = 0.8;
/** How much noise bends a shoreline, as a share of the water weight: a fine wobble and a slow meander that bays and spits follow. */
const SHORE_WOBBLE = 0.49, SHORE_MEANDER = 0.5;

/** The soft ground of an area, with one linear color per vertex, and the flat water planes above it. */
type GroundMeshes = { readonly ground: SurfaceMesh & { readonly color: Float32Array }; readonly water: SurfaceMesh & { readonly color: Float32Array } };

/** Smooth value noise in 0–1, stable per world point. */
export function valueNoise(x: number, z: number) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const corner = (cx: number, cz: number) => {
        const h = Math.imul(cx * 374761393 + cz * 668265263, 1274126177) ^ 0x5bd1e995;
        return ((Math.imul(h ^ (h >>> 13), 1103515245) >>> 0) % 10007) / 10006;
    };
    const top = corner(ix, iz) + (corner(ix + 1, iz) - corner(ix, iz)) * sx;
    const bottom = corner(ix, iz + 1) + (corner(ix + 1, iz + 1) - corner(ix, iz + 1)) * sx;
    return top + (bottom - top) * sz;
}

const smoothstep = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

type Rgb = [number, number, number];

/**
 * Return the water weight and optionally fill the vertex color. Only neighbors on the same
 * level within `BLEND_RADIUS` count. Heights match even where path colors split.
 */
function blendAt(sample: TileSampler, tx: number, tz: number, x: number, z: number, color?: Rgb) {
    const center = sample(tx, tz)!;
    let total = 0, water = 0, weights = 0, trodden = 0;
    color?.fill(0);
    // Broad patches with a finer mottle on top, so a meadow never reads as one flat color.
    const tone = color ? smoothstep(0.2, 0.8, 0.65 * valueNoise(x * 0.23, z * 0.23) + 0.35 * valueNoise(x * 0.9 + 31, z * 0.9 - 12)) : 0;
    for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
            const d = Math.hypot(x - (tx + dx + 0.5), z - (tz + dz + 0.5));
            if (d >= BLEND_RADIUS) continue;
            const tile = dx === 0 && dz === 0 ? center : sample(tx + dx, tz + dz);
            if (!tile || tile.level !== center.level) continue;
            const k = (1 - d / BLEND_RADIUS) ** 2;
            total += k;
            if (isSink(tile.kind)) water += k;
            if (!color) continue;
            if (tile.kind === Ground.Path || tile.kind === Ground.Stairs) trodden += k;
            // Each tile owns its edge vertices. Share the damp rim, but keep earth on the path side.
            if ((tile.kind === Ground.Path) !== (center.kind === Ground.Path)) continue;
            const weight = k ** EDGE_SHARPNESS;
            const [a, b] = groundTones(tile.kind, tile.zone);
            for (let i = 0; i < 3; i++) color[i]! += weight * (a[i]! + (b[i]! - a[i]!) * tone);
            weights += weight;
        }
    }
    const share = total > 0 ? water / total : 0;
    const wobble = share > 0 && share < 1
        ? (valueNoise(x * 0.9 + 17, z * 0.9 - 5) - 0.5) * SHORE_WOBBLE + (valueNoise(x * 0.33 - 41, z * 0.33 + 6) - 0.5) * SHORE_MEANDER : 0;
    if (!color) return share + wobble;
    // Damp, darker earth where a path meets other ground, so a road has an edge and not only a gradient.
    const worn = total > 0 ? trodden / total : 0;
    const rim = 1 - PATH_RIM * smoothstep(0.1, 0.35, worn) * (1 - smoothstep(0.45, 0.8, worn));
    const shade = (0.83 + 0.34 * valueNoise(x * 1.7 - 40, z * 1.7 + 9)) * rim;
    const sand = groundTones(Ground.Sand)[0];
    const shore = smoothstep(0.08, 0.42, share + wobble);
    // A worn trail shows bare path earth, patchy where grass grows back at its sides.
    const wear = TRAIL_EARTH * smoothstep(0.2, 0.75, trailWear(x, z) * (0.75 + 0.5 * valueNoise(x * 2.3 + 3, z * 2.3 - 7)));
    const earth = groundTones(Ground.Path, center.zone)[1];
    for (let i = 0; i < 3; i++) {
        const bank = color[i]! / (weights || 1) * (1 - shore) + sand[i]! * shore;
        color[i] = (bank * (1 - wear) + earth[i]! * wear * 0.88) * shade;
    }
    return share + wobble;
}

/** Height on tile (tx, tz), with the water bed carved in. Only drawn vertices need color. */
function heightAt(sample: TileSampler, tx: number, tz: number, x: number, z: number, color?: Rgb) {
    const tile = sample(tx, tz)!;
    // Blend this tile's own corners: at its far edge, a world lookup would read the neighbor.
    const [nw, ne, se, sw] = tileCorners(sample, tx, tz)!;
    const fx = Math.min(1, Math.max(0, x - tx)), fz = Math.min(1, Math.max(0, z - tz));
    const north = nw + (ne - nw) * fx, south = sw + (se - sw) * fx;
    const base = north + (south - north) * fz + (isSink(tile.kind) ? WATER_DROP : 0);
    const water = blendAt(sample, tx, tz, x, z, color);
    return base - WATER_BED * smoothstep(0.35, 0.75, water);
}

/** The visible ground height at a world point, as the mesh draws it. Zero outside every district. */
export function groundHeight(sample: TileSampler, x: number, z: number) {
    const tx = Math.floor(x), tz = Math.floor(z);
    return sample(tx, tz) ? heightAt(sample, tx, tz, x, z) : 0;
}

/**
 * True when a tile and its eight neighbors are the same flat, dry ground on one level. Nothing blends
 * or dips across such a tile, so one quad draws it without a crack against a finer neighbor.
 */
function uniformTile(sample: TileSampler, tx: number, tz: number) {
    const tile = sample(tx, tz)!;
    if (tile.kind === Ground.Stairs || isSink(tile.kind) || trailNear(tx, tz)) return false;
    for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
            const other = sample(tx + dx, tz + dz);
            if (!other || other.kind !== tile.kind || other.level !== tile.level) return false;
        }
    }
    return true;
}

/** A color multiplier for the ground at a world point, such as the shade of `ground-shade.ts`. */
export type GroundShade = (x: number, z: number) => number;

/**
 * Mesh the ground of the tiles in `[x0, x1) × [z0, z1)`. Mixed tiles get a `GROUND_STEPS` grid, tiles
 * at the water a `SHORE_STEPS` grid; a uniform tile gets one quad. Normals come from the height grid, one step beyond each tile edge.
 * With `shade`, each ground color is scaled by it; the water planes keep their colors.
 */
export function meshGround(sample: TileSampler, x0: number, z0: number, x1: number, z1: number, owns?: Owns, shade?: GroundShade): GroundMeshes {
    const floats: number[] = [], colors: number[] = [], indices: number[] = [];
    const waterFloats: number[] = [], waterColors: number[] = [], waterIndices: number[] = [];
    // Reuse one tile's grid. The outer ring contributes only heights to the normals.
    const heights = new Float64Array((SHORE_STEPS + 3) ** 2);
    const color: Rgb = [0, 0, 0];
    for (let tz = z0; tz < z1; tz++) {
        for (let tx = x0; tx < x1; tx++) {
            const tile = owns && !owns(tx, tz) ? undefined : sample(tx, tz);
            // Stairs with a landing draw as steps in the wall mesh instead of a ramp.
            if (!tile || stairClimb(sample, tx, tz)) continue;
            const shore = touchesWater(sample, tx, tz);
            const steps = uniformTile(sample, tx, tz) ? 1 : shore ? SHORE_STEPS : GROUND_STEPS;
            const step = 1 / steps, span = steps + 3;
            const index = (i: number, j: number) => (j + 1) * span + i + 1;
            for (let j = -1; j <= steps + 1; j++) {
                for (let i = -1; i <= steps + 1; i++) {
                    const x = tx + i * step, z = tz + j * step;
                    const vertex = i >= 0 && i <= steps && j >= 0 && j <= steps;
                    heights[index(i, j)] = heightAt(sample, tx, tz, x, z, vertex ? color : undefined);
                    if (!vertex) continue;
                    const light = shade ? shade(x, z) : 1;
                    colors.push(color[0] * light, color[1] * light, color[2] * light, 1);
                }
            }
            const at = (i: number, j: number) => heights[index(i, j)]!;
            const base = floats.length / FLOATS_PER_VERTEX;
            for (let j = 0; j <= steps; j++) {
                for (let i = 0; i <= steps; i++) {
                    const x = tx + i * step, z = tz + j * step;
                    const nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1);
                    const length = Math.hypot(nx, 2 * step, nz);
                    floats.push(x, at(i, j), z, x, nx / length, (2 * step) / length, nz / length, z);
                }
            }
            const row = steps + 1;
            for (let j = 0; j < steps; j++) {
                for (let i = 0; i < steps; i++) {
                    const a = base + j * row + i;
                    // Counter-clockwise seen from above (+y), with z pointing toward the viewer.
                    indices.push(a, a + row, a + row + 1, a, a + row + 1, a + 1);
                }
            }
            if (shore) {
                const y = tile.level * LEVEL_RISE - WATER_DROP;
                const w = waterFloats.length / FLOATS_PER_VERTEX;
                for (const [x, z] of [[tx, tz], [tx, tz + 1], [tx + 1, tz + 1], [tx + 1, tz]] as const) {
                    waterFloats.push(x, y, z, x, 0, 1, 0, z);
                    waterColors.push(...waterColor(sample, x, z, tile.level), 1);
                }
                waterIndices.push(w, w + 1, w + 2, w, w + 2, w + 3);
            }
        }
    }
    return {
        ground: { vertices: new Float32Array(floats), indices: new Uint32Array(indices), color: new Float32Array(colors) },
        water: { vertices: new Float32Array(waterFloats), indices: new Uint32Array(waterIndices), color: new Float32Array(waterColors) },
    };
}

/** Water color at a tile corner: deep where all four tiles around it hold water, pale toward a bank. */
function waterColor(sample: TileSampler, cx: number, cz: number, level: number) {
    let wet = 0;
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
        const tile = sample(cx + dx, cz + dz);
        if (tile && tile.level === level && isSink(tile.kind)) wet++;
    }
    // A narrow stream has only two wet neighbors on either bank. Vary its color too.
    const depth = smoothstep(0.12, 0.83, wet / 4) * (0.54 + 0.46 * valueNoise(cx * 0.7, cz * 0.7));
    return [0, 1, 2].map((i) => waterTones.shallow[i]! + (waterTones.deep[i]! - waterTones.shallow[i]!) * depth);
}

/** A water tile, or a tile on the same level next to one. Land hides the plane where it rises above. */
export function touchesWater(sample: TileSampler, tx: number, tz: number) {
    const level = sample(tx, tz)!.level;
    for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
            const tile = sample(tx + dx, tz + dz);
            if (tile && tile.level === level && isSink(tile.kind)) return true;
        }
    }
    return false;
}
