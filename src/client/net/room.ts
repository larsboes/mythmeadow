import { createMovementIntent, isMovementKey, type CardinalKey } from "./movement-intent";

const importRoomRuntime = () => Promise.all([
    import("@dylanebert/shallot/app"),
    import("@dylanebert/shallot/multiplayer"),
    import("../../game/farm"),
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

    // A modifier or layout change can change `key` between down and up (e.g. Numpad2).
    const keySource = ({ code, key }: KeyboardEvent) => `keyboard:${code && code !== "Unidentified" ? code : key.toLowerCase()}`;
    window.addEventListener("keydown", (event) => {
        if (!canMove() || event.metaKey || event.ctrlKey || event.altKey ||
            event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
        const key = event.key.toLowerCase();
        shift = event.shiftKey;
        if (!isMovementKey(key)) return;
        event.preventDefault();
        if (!event.repeat) press(key, event.timeStamp, keySource(event));
    });
    window.addEventListener("keyup", (event) => {
        intent.release(keySource(event));
        shift = event.shiftKey;
    });
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });

    return {
        onPress(callback: () => void) { notifyPressed = callback; },
        pressTouch: (key: CardinalKey, source: string, timestamp: number) => press(key, timestamp, source),
        releaseTouch: intent.release,
        setTouchRun: (enabled: boolean) => { touchRun = enabled; },
        currentStep(now: number, pendingRetry = false) {
            const step = intent.step(now, shift || touchRun);
            // A modal must cancel a held modifier or a retry even between directional taps.
            if (!step && !shift && !pendingRetry) return;
            if (canMove()) return step;
            clear();
        },
        consumeTap: intent.consumeTap,
        discardTap: intent.discardTap,
        clear,
    };
}
