import { createMovementIntent, isMovementKey } from "./movement-intent";

const importRoomRuntime = () => Promise.all([
    import("@dylanebert/shallot/app"),
    import("@dylanebert/shallot/multiplayer"),
    import("../../server/room/farm"),
]);

let roomRuntime: ReturnType<typeof importRoomRuntime> | undefined;

/** Lazily load and cache the Shallot ECS + room client runtime. */
export function loadRoomRuntime() {
    return roomRuntime ??= importRoomRuntime().catch((error) => {
        roomRuntime = undefined;
        throw error;
    });
}

export type RoomRuntime = Awaited<ReturnType<typeof loadRoomRuntime>>;

/** Manage WASD / arrow-key movement state while respecting open modals and inputs. */
export function mountMovementInput(
    canMove: () => boolean,
    onManualMove: () => void,
) {
    const intent = createMovementIntent();
    let running = false;
    let notifyPressed: (() => void) | undefined;

    window.addEventListener("keydown", (event) => {
        if (!canMove() || event.metaKey || event.ctrlKey || event.altKey ||
            event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
        const key = event.key.toLowerCase();
        running = event.shiftKey;
        if (!isMovementKey(key)) return;
        event.preventDefault();
        if (event.repeat) return;
        const now = performance.now();
        const pressedAt = event.timeStamp > 0 && event.timeStamp <= now ? event.timeStamp : now;
        intent.press(key, running, pressedAt);
        onManualMove();
        notifyPressed?.();
    });
    window.addEventListener("keyup", (event) => {
        const key = event.key.toLowerCase();
        if (isMovementKey(key)) intent.release(key);
        running = event.shiftKey;
    });
    window.addEventListener("blur", intent.clear);

    return {
        onPress(callback: () => void) { notifyPressed = callback; },
        currentStep: (now: number) => intent.step(now, running),
        discardTap: intent.discardTap,
        clear: intent.clear,
    };
}
