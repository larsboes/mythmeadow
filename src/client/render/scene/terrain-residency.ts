import { districts, type DistrictCrossing, type ValleyPosition } from "../../../domain/valley-map";
import { headingStep, type Heading } from "./heading";
import { districtCanvasSize, LEVEL_HEIGHT, projectWorld, SX, SY } from "./projection";

export const reducedTerrainScale = 0.5;

// The cloud puffs and sea fade extend beyond the diamond at sea level. Raised
// columns have a smaller border for snow, foam and cliff faces.
const fringeTiles = 6;
const terracePadding = 24;
const diamonds = districts.map(({ origin, size, terrain }) => {
    const [x, top] = projectWorld(...origin);
    return { x, y: top + size * SY, size, lift: terrain.maxLevel * LEVEL_HEIGHT };
});

/** Test the nearest point of the viewport against the projected ground, not its transparent corners. */
export function groundInView(id: number, x: number, y: number, halfWidth: number, halfHeight: number) {
    const d = diamonds[id]!;
    const dx = Math.max(0, Math.abs(d.x - x) - halfWidth);
    const dy = Math.max(0, Math.abs(d.y - y) - halfHeight);
    // Expanding each world axis by a tile adds two units to the projected diamond radius.
    if (dx / SX + dy / SY <= d.size + 2 * fringeTiles) return true;
    if (!d.lift) return false;
    const raisedY = Math.max(0, d.y - d.lift - y - halfHeight, y - halfHeight - d.y);
    return Math.max(0, dx - terracePadding) / SX + Math.max(0, raisedY - terracePadding) / SY <= d.size;
}

/** Local position and ordered exits used to retain full detail ahead of the camera. */
export type TerrainApproach = {
    avatar: Pick<ValleyPosition, "x" | "z"> & { direction: Heading };
    crossings: readonly DistrictCrossing[];
};

/** Rank visible forward exits behind the active district. Keep offscreen preloads last. */
export function fullTierDistricts(camera: readonly number[], avatar?: TerrainApproach["avatar"],
    crossings: readonly DistrictCrossing[] = []): Set<number> {
    if (!avatar || !crossings.length) return new Set(camera);
    const full = new Set(camera.slice(0, 1));
    const beyond: number[] = [];
    const [dx, dz] = headingStep(avatar.direction);
    for (const { tile: [x, z], step, district } of crossings) {
        const ox = x - avatar.x, oz = z - avatar.z;
        const ahead = ox * dx + oz * dz;
        // At the exit itself, face the crossing step, not the (possibly remote) destination.
        if (ox === 0 && oz === 0 ? step[0] === dx && step[1] === dz
            : ahead > 0 && ahead >= Math.abs(ox * dz - oz * dx)) {
            if (camera.includes(district)) full.add(district);
            else beyond.push(district);
        }
    }
    for (const id of camera) full.add(id);
    for (const id of beyond) full.add(id);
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

const allDistricts = districts.map((_, district) => district);

/** Keep crossing preloads active, but pause unrelated base bakes until the local stride ends. */
export function nextReducedTarget(
    priorities: readonly number[], ready: Pick<ReadonlySet<number>, "has">, pending: number | undefined, moving: boolean,
) {
    const missing = (id: number) => !ready.has(id);
    return priorities.find(missing) ?? (moving ? undefined : pending ?? allDistricts.find(missing));
}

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
 * (iPhone 16, two-year-old Android; the walking-lag item in TODO.md) here before changing the policy.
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
