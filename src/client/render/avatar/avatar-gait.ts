export const gaitFrames = [0, 1, 2, 3, 4, 5, 6, 7] as const;
type GaitFrame = typeof gaitFrames[number];
export type Gait = "walk" | "run";
export type GaitPose = `${Gait}-${GaitFrame}`;

/** A full left–right cycle spans two tiles; progress comes from the rendered root, not a second clock. */
export function gaitPhase(
    track: { lead: boolean; fromX: number; fromZ: number; x: number; z: number }, x: number, z: number,
) {
    const length = Math.abs(track.x - track.fromX) + Math.abs(track.z - track.fromZ);
    if (length === 0) return 0;
    const progress = Math.max(0, Math.min(1, 1 - (Math.abs(track.x - x) + Math.abs(track.z - z)) / length));
    return (Number(track.lead) + progress) / 2 % 1;
}

export function gaitFrame(phase: number) {
    return gaitFrames[Math.round(phase * gaitFrames.length) % gaitFrames.length]!;
}

export function gaitPose(gait: Gait, frame: GaitFrame): GaitPose {
    return `${gait}-${frame}`;
}

const gaitShape = {
    walk: { reach: Math.sin(.50), arm: .38, knee: .49, lift: .075 },
    run: { reach: Math.sin(.62), arm: .52, knee: .76, lift: .18 },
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
