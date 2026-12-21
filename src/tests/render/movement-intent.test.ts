import { expect, test } from "bun:test";
import { createMovementIntent, tapBufferMs, tapExpired } from "../../client/net/movement-intent";
import { confirmedStepAnimationMs, keyboardStepAnimationMs, manualStepInterval, routeStepIntervalMs } from "../../client/movement-timing";

test("a quick reversal survives keyup during cooldown and is sent only once", () => {
    const intent = createMovementIntent();
    intent.press("arrowdown", false, 0);
    expect(intent.step(0, false)).toEqual({ dx: 0, dz: 1, running: false, pressedAt: 0 });
    intent.discardTap();
    intent.release("arrowdown");
    intent.press("arrowup", false, 72);
    intent.release("arrowup");
    expect(intent.step(manualStepInterval(false), false)).toEqual({ dx: 0, dz: -1, running: false, pressedAt: 72 });
    intent.discardTap();
    expect(intent.step(150, false)).toBeUndefined();
});

test("the newest direction takes priority and releases back to the previous held key", () => {
    const intent = createMovementIntent();
    intent.press("w", false, 0);
    intent.press("s", false, 60);
    expect(intent.step(80, true)).toEqual({ dx: 0, dz: 1, running: true, pressedAt: 60 });
    intent.discardTap();
    expect(intent.step(90, false)).toEqual({ dx: 0, dz: 1, running: false });
    intent.release("s");
    expect(intent.step(100, false)).toEqual({ dx: 0, dz: -1, running: false });
});

test("keys on both axes walk diagonally and name their straight parts, newest first", () => {
    const intent = createMovementIntent();
    intent.press("w", false, 0);
    intent.press("arrowright", false, 60);
    expect(intent.step(80, false)).toEqual({ dx: 1, dz: -1, running: false, pressedAt: 60, slide: [[1, 0], [0, -1]] });
    intent.discardTap();
    expect(intent.step(90, false)).toEqual({ dx: 1, dz: -1, running: false, slide: [[1, 0], [0, -1]] });
    intent.release("w");
    expect(intent.step(100, false)).toEqual({ dx: 1, dz: 0, running: false });
});

test("a released tap remembers Shift and overwrites rather than queues earlier taps", () => {
    const intent = createMovementIntent();
    intent.press("a", false, 0);
    intent.release("a");
    intent.press("s", true, 70);
    intent.release("s");
    expect(intent.step(150, false)).toEqual({ dx: 0, dz: 1, running: true, pressedAt: 70 });
    intent.discardTap();
    expect(intent.step(150, false)).toBeUndefined();
});

test("canceling a touch removes its buffered step without releasing the same direction on keyboard", () => {
    const intent = createMovementIntent();
    intent.press("arrowdown", false, 0);
    intent.discardTap();
    intent.press("arrowdown", false, 20, "pointer:1");
    intent.release("pointer:1", true);
    expect(intent.step(25, false)).toEqual({ dx: 0, dz: 1, running: false });
    intent.release("arrowdown");
    expect(intent.step(25, false)).toBeUndefined();
});

test("a consumed tap can be restored once without counting a second press", () => {
    const intent = createMovementIntent();
    intent.press("arrowdown", false, 0);
    expect(intent.step(15, true)).toMatchObject({ running: true });
    const retry = intent.consumeTap(true)!;
    intent.release("arrowdown");
    expect(intent.step(200, false)).toBeUndefined();
    expect(retry(250)).toBe(true);
    expect(intent.step(250, false)).toEqual({ dx: 0, dz: 1, running: true });
    expect(intent.consumeTap(true)).toBeUndefined();
    expect(retry(300)).toBe(false);
});

test("a newer press, blur, or pointer cancel prevents a refused tap from replaying", () => {
    const intent = createMovementIntent();
    const source = "pointer:1";
    for (const interrupt of [() => intent.press("w", false, 40), intent.clear, () => intent.release(source, true)]) {
        intent.clear();
        intent.press("arrowdown", false, 0, source);
        const retry = intent.consumeTap(false)!;
        interrupt();
        expect(retry(50)).toBe(false);
    }
});

test("the local interpolation is still moving at the next keyboard send boundary", () => {
    for (const running of [false, true]) {
        const cadence = manualStepInterval(running);
        const duration = keyboardStepAnimationMs(running);
        expect(duration).toBeGreaterThan(cadence);
        expect(duration - cadence).toBeLessThan(1000 / 60);
    }
});

test("confirmed animation covers click-route cadence without shortening run predictions", () => {
    expect(confirmedStepAnimationMs(false)).toBeGreaterThan(routeStepIntervalMs);
    expect(confirmedStepAnimationMs(false) - routeStepIntervalMs).toBeLessThan(1000 / 60);
    expect(confirmedStepAnimationMs(true)).toBe(keyboardStepAnimationMs(true));
});

test("a delayed held key keeps its press time for the first sent step only", () => {
    const intent = createMovementIntent();
    const pressedAt = 25;
    const firstSendAt = pressedAt + 2 * manualStepInterval(false);
    intent.press("arrowdown", false, pressedAt);
    expect(intent.step(firstSendAt, true)).toEqual({ dx: 0, dz: 1, running: true, pressedAt });
    intent.discardTap();
    expect(intent.step(firstSendAt + manualStepInterval(true), true)).toEqual({ dx: 0, dz: 1, running: true });
});

test("stale taps expire and blur clears both taps and held keys", () => {
    const intent = createMovementIntent();
    intent.press("arrowright", false, 0);
    intent.release("arrowright");
    expect(intent.step(200, false)).toBeUndefined();
    intent.press("arrowleft", true, 201);
    intent.clear();
    expect(intent.step(202, true)).toBeUndefined();
});

/** Press and release a tap at 0 ms, then run frames at the given wall-clock times; return the last step. */
function tapThroughFrames(times: readonly number[]) {
    const intent = createMovementIntent();
    intent.press("arrowright", false, 0);
    intent.release("arrowright");
    let previous = 0;
    let step;
    for (const now of times) {
        intent.frame(now - previous);
        previous = now;
        step = intent.step(now, false);
    }
    return step;
}
const frameTimes = (frameMs: number, until: number) =>
    Array.from({ length: Math.floor(until / frameMs) }, (_, index) => (index + 1) * frameMs);
const tapRight = { dx: 1, dz: 0, running: false, pressedAt: 0 };

test("frames under about 11 fps keep the fixed tap buffer", () => {
    for (const frameMs of [0, 1000 / 60, tapBufferMs / 2 - 1]) {
        expect(tapExpired(tapBufferMs - 1, frameMs)).toBe(false);
        expect(tapExpired(tapBufferMs, frameMs)).toBe(true);
    }
    for (const frameMs of [1000 / 60, 1000 / 30, 89]) {
        const lastLive = Math.floor((tapBufferMs - 1) / frameMs) * frameMs;
        expect(tapThroughFrames(frameTimes(frameMs, lastLive))).toEqual(tapRight);
        expect(tapThroughFrames(frameTimes(frameMs, lastLive + frameMs))).toBeUndefined();
    }
});

test("a slow frame rate keeps a released tap for two frames", () => {
    expect(tapThroughFrames([100, 200])).toEqual(tapRight);
    expect(tapThroughFrames([100, 200, 300])).toBeUndefined();
    expect(tapThroughFrames([250, 500])).toEqual(tapRight);
    expect(tapThroughFrames([250, 500, 750])).toBeUndefined();
});

test("a main-thread stall after quick frames keeps the tap for the frame that follows it", () => {
    // Quick frames, then 150 ms without one; the fixed buffer alone would drop the tap at 180 ms.
    expect(tapThroughFrames([17, 34, 51, 86, 236])).toEqual(tapRight);
    expect(tapThroughFrames([17, 34, 51, 86, 236, 253])).toBeUndefined();
});

test("at 10 fps a quick reversal is still sent on the first frame after the cooldown", () => {
    const intent = createMovementIntent();
    intent.press("arrowdown", false, 0);
    expect(intent.step(0, false)).toEqual({ dx: 0, dz: 1, running: false, pressedAt: 0 });
    intent.consumeTap(false);
    intent.release("arrowdown");
    intent.press("arrowup", false, 5);
    intent.release("arrowup");
    // The walking cooldown ends at 145 ms, between frames; the next frame is past the fixed buffer.
    expect(5 + tapBufferMs).toBeLessThan(200);
    intent.frame(100);
    expect(intent.step(100, false)).toEqual({ dx: 0, dz: -1, running: false, pressedAt: 5 });
    intent.frame(100);
    expect(intent.step(200, false)).toEqual({ dx: 0, dz: -1, running: false, pressedAt: 5 });
});
