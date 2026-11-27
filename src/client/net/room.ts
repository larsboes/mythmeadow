import { createMovementIntent, isMovementKey, type CardinalKey } from "./movement-intent";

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


/** Feed keyboard and on-screen controls through the same movement and tap buffer. */
export function mountMovementInput(
    canMove: () => boolean,
    onManualMove: () => void,
) {
    const intent = createMovementIntent();
    let shift = false;
    let touchRun = false;
    let notifyPressed: (() => void) | undefined;

    function press(key: Parameters<typeof intent.press>[0], timestamp: number, source?: string) {
        if (!canMove()) return false;
        const now = performance.now();
        intent.press(key, shift || touchRun, timestamp > 0 && timestamp <= now ? timestamp : now, source);
        onManualMove();
        notifyPressed?.();
        return true;
    }

    function clear() {
        shift = false;
        intent.clear();
    }

    window.addEventListener("keydown", (event) => {
        if (!canMove() || event.metaKey || event.ctrlKey || event.altKey ||
            event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
        const key = event.key.toLowerCase();
        shift = event.shiftKey;
        if (!isMovementKey(key)) return;
        event.preventDefault();
        if (!event.repeat) press(key, event.timeStamp);
    });
    window.addEventListener("keyup", (event) => {
        const key = event.key.toLowerCase();
        if (isMovementKey(key)) intent.release(key);
        shift = event.shiftKey;
    });
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });

    return {
        onPress(callback: () => void) { notifyPressed = callback; },
        pressTouch: (key: CardinalKey, source: string, timestamp: number) => press(key, timestamp, source),
        releaseTouch: intent.release,
        setTouchRun: (enabled: boolean) => { touchRun = enabled; },
        currentStep(now: number) {
            if (canMove()) return intent.step(now, shift || touchRun);
            clear();
        },
        discardTap: intent.discardTap,
        clear,
    };
}
