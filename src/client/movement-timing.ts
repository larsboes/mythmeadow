/** Minimum interval after sending a keyboard step. The server still validates its own cooldown. */
export function manualStepInterval(running: boolean) {
    return running ? 100 : 145;
}

/** Minimum interval after sending a click-route step. */
export const routeStepIntervalMs = 155;

/** Give a local step enough animation time to reach the next refresh after the cooldown. */
export function keyboardStepAnimationMs(running: boolean) {
    return manualStepInterval(running) + 8;
}

/** Interpolate confirmed moves through the longest normal step interval, including click routes. */
export function confirmedStepAnimationMs(running: boolean) {
    return running ? keyboardStepAnimationMs(true) : routeStepIntervalMs + 8;
}

/**
 * How long a local step preview waits for the room to confirm it before snapping back. A
 * confirmation needs one round trip plus up to one walking cooldown on the server (`MOVE_INTERVAL`,
 * 7 ticks at 60 Hz, about 117 ms). 400 ms covers a 250 ms round trip on a deployed server and slow
 * CI runners. The previous 220 ms expired before late but correct confirmations arrived. A step the
 * room rejects still snaps back, just later.
 */
export const previewWindowMs = 400;
