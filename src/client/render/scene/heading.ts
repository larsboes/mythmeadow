export const SX = 30;
export const SY = 15;
export const headings = [0, 1, 2, 3] as const;
export type Heading = typeof headings[number];

const steps = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

/** Unit displacement in world tiles for the avatar's facing. */
export const headingStep = (heading: Heading) => steps[heading];

/** Resolve a cardinal world step, including the case where the district origin changes. */
export function stepHeading(fromX: number, fromZ: number, x: number, z: number): Heading {
    return x > fromX ? 1 : x < fromX ? 3 : z < fromZ ? 2 : 0;
}

/** Unit tile displacement in the same screen axes as the Storybook projection. */
export function projectedHeading(heading: Heading): readonly [number, number] {
    const [x, z] = headingStep(heading);
    return [(x - z) * SX, (x + z) * SY];
}

/** The mesh faces +Z. Its yaw projects that axis to [sin(yaw), sin(tilt) * cos(yaw)]. */
export function headingYaw(heading: Heading, tilt: number) {
    const [x, y] = projectedHeading(heading);
    return Math.atan2(x * Math.sin(tilt), y);
}
