import { avatarStrideActive } from "../render/scene/avatar-motion";
import type { SceneState } from "../render/scene/projection";
import { SKIRT_BASE } from "./terrain-mesh";

const IDLE_INTERVAL = 1000 / 30;
const SETTLE_MS = 850;
// rAF timestamps at 60 Hz alternate between slightly different multiples of 16.67 ms.
const CLOCK_TOLERANCE = 0.5;

/** Keep checking for motion every display tick, even when skipping ambient frames. */
export function framePolicy(state: Pick<SceneState, "avatars" | "movePreview">, busy: () => boolean) {
    let awakeUntil = -1;
    const wake = (now: number) => { awakeUntil = now + SETTLE_MS; };
    function shouldStep(now: number, previous: number) {
        if (awakeUntil < 0 || state.movePreview || busy()) wake(now);
        for (const track of state.avatars.values()) {
            if (avatarStrideActive(track, now)) wake(now);
        }
        return now < awakeUntil || now - previous >= IDLE_INTERVAL - CLOCK_TOLERANCE;
    }
    return { wake, shouldStep };
}

/** The close, downward walking view needs only the inner ring. Ignore the initial unplaced camera. */
export function needsWideView(eyeY: number, down: number, width: number, height: number) {
    return eyeY > 0 && (eyeY > 7.5 || down < 0.58 || width > 2 * height);
}

const FULL_DISTANCE = 60, FIRST_SPLIT = 10, FULL_CASCADES = 4;
const ratio = (FULL_DISTANCE / FIRST_SPLIT) ** (1 / (FULL_CASCADES - 1));
const nearDistance = FIRST_SPLIT * ratio ** (FULL_CASCADES - 2);

export const fullShadows = { maximumDistance: FULL_DISTANCE, numCascades: FULL_CASCADES, firstCascadeFarBound: FIRST_SPLIT };
const nearShadows = { ...fullShadows, maximumDistance: nearDistance, numCascades: FULL_CASCADES - 1 };

/**
 * Drop only a cascade entirely beyond the visible valley. Shallot splits depth geometrically:
 * ending at the penultimate split keeps the other boundaries and texel sizes unchanged.
 * The top ray descends least. Along one unit of camera depth it drops sin(pitch) minus
 * cos(pitch) times tan(fov/2). Keep a margin for smoothing and hysteresis on the way back.
 */
export function shadowRange(eyeY: number, down: number, halfFovTangent: number, full: boolean) {
    const drop = down - Math.sqrt(Math.max(0, 1 - down * down)) * halfFovTangent;
    const margin = full ? 2 : 1;
    return drop > 0 && eyeY - SKIRT_BASE + margin < nearDistance * drop ? nearShadows : fullShadows;
}
