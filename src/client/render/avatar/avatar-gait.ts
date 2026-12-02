export const gaitFrames = [0, 1, 2, 3, 4, 5, 6, 7] as const;
type GaitFrame = typeof gaitFrames[number];
export type Gait = "walk" | "run";
export type GaitPose = `${Gait}-${GaitFrame}`;

/** Advance the cycle by the distance the avatar actually rendered. */
export function gaitPhase(start: number, tiles: number, gait: Gait) {
    return (start + tiles / (2 * gaitStrideTiles(gait))) % 1;
}

/** Distance traveled while one heel supports the avatar on level ground. */
export function gaitStrideTiles(gait: Gait) {
    return gaitShape[gait].stanceTiles;
}

/** Distance the avatar has moved since its supporting heel touched down. */
export function gaitContactTravel(gait: Gait, phase: number) {
    return (phase * 2 % 1) * gaitStrideTiles(gait);
}

/** Ease out the elevation correction as the supporting heel gives way to the next foot. */
export function gaitRiseWeight(phase: number) {
    const remaining = Math.min(1, 2 * (1 - (phase * 2 % 1)));
    return remaining * remaining * (3 - 2 * remaining);
}

export function gaitFrame(phase: number) {
    return gaitFrames[Math.round(phase * gaitFrames.length) % gaitFrames.length]!;
}

export function gaitPose(gait: Gait, frame: GaitFrame): GaitPose {
    return `${gait}-${frame}`;
}

const gaitShape = {
    walk: { stanceTiles: .72, reach: .60, arm: .38, knee: .49, lift: .075 },
    run: { stanceTiles: .86, reach: .72, arm: .52, knee: .76, lift: .18 },
} as const;
const contactRadius = 1.44;

/** Contact at the start of each half-cycle; the swing leg flexes and clears the ground at passing. */
export function strideAt(phase: number, side: number, running: boolean) {
    const shape = gaitShape[running ? "run" : "walk"];
    const cycle = (phase + (side > 0 ? .5 : 0)) % 1;
    const wave = Math.cos(cycle * Math.PI * 2);
    const swing = cycle >= .5 ? Math.sin((cycle - .5) * Math.PI * 2) : 0;
    // Heel travel is proportional to sin(pitch). Retreat evenly with rendered distance during
    // stance, then ease the return through swing. Keep the arms on their original curve.
    const pitch = Math.asin(shape.reach * (cycle < .5 ? 4 * cycle - 1 : -wave));
    return {
        pitch,
        armDrive: -wave * shape.arm,
        knee: -swing * shape.knee,
        // Keep the heel on the ground through contact rather than rotating it up around the hip.
        lift: swing * shape.lift - contactRadius * (1 - Math.cos(pitch)),
    };
}
