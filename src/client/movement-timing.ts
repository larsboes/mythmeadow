/**
 * Minimum interval after sending a keyboard step of `length` tiles (`stepLength`). The server still
 * validates its own cooldown.
 */
export function manualStepInterval(running: boolean, length = 1) {
    return (running ? 100 : 145) * length;
}

/** Minimum interval after sending a click-route step. */
export const routeStepIntervalMs = 155;

// A sprint cooldown can miss the next refresh by almost a frame at 60 Hz.
// Bridge that gap visually without delaying input or changing the room cadence.
const walkOverlapMs = 8;
const sprintOverlapMs = 16;

/** Budget one step plus part of the unfinished motion on a continuous sprint. */
export function keyboardStepAnimationMs(running: boolean, remainingMs = 0, length = 1) {
    if (!running) return manualStepInterval(false, length) + walkOverlapMs;
    // Paying all the leftover time accumulates lag. Paying none accelerates
    // the camera each time the next send arrives a refresh earlier.
    const carry = Math.min(sprintOverlapMs, Math.max(0, remainingMs)) / 2;
    return manualStepInterval(true, length) + sprintOverlapMs + carry;
}

/** Interpolate confirmed moves through the longest normal step interval, including click routes. */
export function confirmedStepAnimationMs(running: boolean, length = 1) {
    return running ? keyboardStepAnimationMs(true, 0, length) : routeStepIntervalMs * length + walkOverlapMs;
}

/**
 * How long a local step preview waits for the room to confirm it before snapping back. A
 * confirmation needs one round trip plus up to one walking cooldown on the server (`MOVE_INTERVAL`,
 * 7 ticks at 60 Hz, about 117 ms). 400 ms covers a 250 ms round trip on a deployed server and slow
 * CI runners. The previous 220 ms expired before late but correct confirmations arrived. A step the
 * room rejects still snaps back, just later.
 */
export const previewWindowMs = 400;
