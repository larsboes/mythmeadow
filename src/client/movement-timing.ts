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
