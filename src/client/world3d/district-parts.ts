import { type GroundShade, meshGround } from "./ground-mesh";
import { type Owns, Surface, type SurfaceMesh, type TileSampler } from "./terrain-mesh";
import { meshWalls } from "./wall-mesh";

/** One drawable part of a district: the tiles of one world chunk with one surface. */
export type DistrictPart = { readonly chunk: string; readonly surface: Surface; readonly color?: Float32Array } & SurfaceMesh;

type AreaPart = Omit<DistrictPart, "chunk">;

/** Mesh the tiles in `[x0, x1) × [z0, z1)`: the soft ground, water planes and cliff walls. `shade` darkens the ground. */
export function meshArea(sample: TileSampler, x0: number, z0: number, x1: number, z1: number, owns?: Owns, shade?: GroundShade): AreaPart[] {
    const { ground, water } = meshGround(sample, x0, z0, x1, z1, owns, shade);
    const walls = meshWalls(sample, x0, z0, x1, z1, owns);
    const parts: AreaPart[] = [];
    if (ground.indices.length) parts.push({ surface: Surface.Ground, ...ground });
    if (water.indices.length) parts.push({ surface: Surface.Water, ...water });
    if (walls) parts.push({ surface: Surface.Cliff, ...walls });
    return parts;
}

/** Mesh a whole district at once. Tests and the size report use this form. */
export function meshDistrict(sample: TileSampler, [ox, oz]: readonly [number, number], size: number) {
    return meshArea(sample, ox, oz, ox + size, oz + size);
}

/**
 * Mesh a district split along world chunks, so the renderer can cull each chunk on its own. With
 * `owns`, only the tiles it accepts are meshed: pass a box that includes the verge and a rule that
 * picks this district's tiles from it.
 */
export function meshDistrictParts(sample: TileSampler, [ox, oz]: readonly [number, number], size: number, chunkSize: number, owns?: Owns, shade?: GroundShade): DistrictPart[] {
    const parts: DistrictPart[] = [];
    const first = (value: number) => Math.floor(value / chunkSize) * chunkSize;
    for (let cz = first(oz); cz < oz + size; cz += chunkSize) {
        for (let cx = first(ox); cx < ox + size; cx += chunkSize) {
            const x0 = Math.max(cx, ox), z0 = Math.max(cz, oz);
            const x1 = Math.min(cx + chunkSize, ox + size), z1 = Math.min(cz + chunkSize, oz + size);
            for (const part of meshArea(sample, x0, z0, x1, z1, owns, shade)) parts.push({ chunk: `${cx},${cz}`, ...part });
        }
    }
    return parts;
}
