import { districts, type DistrictCrossing, type ValleyPosition } from "../../../domain/valley-map";
import { headingStep, type Heading } from "./heading";
import { districtCanvasSize } from "./projection";

export const reducedTerrainScale = 0.5;

/** Local position and ordered exits used to retain full detail ahead of the camera. */
export type TerrainApproach = {
    avatar: Pick<ValleyPosition, "x" | "z"> & { direction: Heading };
    crossings: readonly DistrictCrossing[];
};

/** Camera districts first, then distinct exits in the avatar's forward cone, nearest first. */
export function fullTierDistricts(camera: readonly number[], avatar?: TerrainApproach["avatar"],
    crossings: readonly DistrictCrossing[] = []): Set<number> {
    const full = new Set(camera);
    if (!avatar) return full;
    const [dx, dz] = headingStep(avatar.direction);
    for (const { tile: [x, z], step, district } of crossings) {
        const ox = x - avatar.x, oz = z - avatar.z;
        const ahead = ox * dx + oz * dz;
        // At the exit itself, face the crossing step, not the (possibly remote) destination.
        if (ox === 0 && oz === 0 ? step[0] === dx && step[1] === dz
            : ahead > 0 && ahead >= Math.abs(ox * dz - oz * dx)) full.add(district);
    }
    return full;
}

/** Nominal RGBA storage of a raster; Safari's process and GPU memory can differ. */
export function rasterBytes({ width, height }: { width: number; height: number }) {
    return width * height * 4;
}

/** Finished-terrain canvas of each district in zone order: size in pixels and nominal RGBA bytes. */
export const districtRasters = districts.map(({ size }) => {
    const { width, height } = districtCanvasSize(size);
    return { width, height, bytes: rasterBytes({ width, height }) };
});

/** Select the next warm job without racing the worker for its current district. */
export function nextMainTarget(
    urgent: readonly number[],
    priorities: readonly number[],
    ready: Pick<ReadonlySet<number>, "has">,
    workerTarget: number | undefined,
    waitingForGround?: (district: number) => boolean,
) {
    const canBake = (district: number) => district !== workerTarget && !ready.has(district) && !waitingForGround?.(district);
    return urgent.find(canBake) ?? priorities.find(canBake);
}

/**
 * Full-tier byte ceiling follows the camera and directional crossing set, not valley size or a
 * fixed district count: a fixed limit of 8 districts caused frame stalls (11 intervals over 34 ms
 * on a six-district tour, versus 1 with every district, 2026-11-28). Record target-device results
 * (iPhone 16, two-year-old Android; issue #7) here before changing the policy.
 */
export function terrainBudget(full: ReadonlySet<number>) {
    let bytes = 0;
    for (const district of full) bytes += districtRasters[district]!.bytes;
    return bytes;
}

/** Reduced canvases are never evicted; account for rounding at each raster edge. */
export const reducedTerrainBudget = districtRasters.reduce((sum, { width, height }) => sum + rasterBytes({
    width: Math.ceil(width * reducedTerrainScale), height: Math.ceil(height * reducedTerrainScale),
}), 0);
