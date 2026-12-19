import { expect, test } from "bun:test";
import { headingYaw, stepHeading, SX, SY } from "../../client/render/avatar/heading";

/** The screen axes the baked sprites face along. */
const projectWorld = (x: number, z: number) => [(x - z) * SX, (x + z) * SY] as const;

const cardinal = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

test("every baked view faces along the projected tile step, not just into the right quadrant", () => {
    const [x, y] = projectWorld(5, 7);
    for (const [dx, dz] of cardinal) {
        const [nextX, nextY] = projectWorld(5 + dx, 7 + dz);
        const travel = [nextX - x, nextY - y];
        const length = Math.hypot(...travel);
        const tilt = .33;
        const yaw = headingYaw(stepHeading(5, 7, 5 + dx, 7 + dz), tilt);
        const forward = [Math.sin(yaw), Math.sin(tilt) * Math.cos(yaw)];
        const viewLength = Math.hypot(...forward);
        expect(forward[0]! / viewLength).toBeCloseTo(travel[0]! / length, 8);
        expect(forward[1]! / viewLength).toBeCloseTo(travel[1]! / length, 8);
    }
});
