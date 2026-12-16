import { groundHeight } from "./ground-mesh";
import type { TileSampler } from "./terrain-mesh";

type Vec3 = readonly [number, number, number];

/** Ray march step in world units: a quarter tile finds the right tile without a visible miss. */
const pickStep = 0.25;
const pickReach = 400;

/** The world tile where a ray first reaches the ground, or undefined when it misses the valley. */
export function pickTile(sample: TileSampler, origin: Vec3, direction: Vec3): [number, number] | undefined {
    for (let t = 0; t < pickReach; t += pickStep) {
        const x = origin[0] + direction[0] * t, y = origin[1] + direction[1] * t, z = origin[2] + direction[2] * t;
        const tx = Math.floor(x), tz = Math.floor(z);
        if (sample(tx, tz) !== undefined && y <= groundHeight(sample, x, z)) return [tx, tz];
    }
    return undefined;
}
