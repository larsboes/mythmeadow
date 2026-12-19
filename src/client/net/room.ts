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
    // Movement keys that are physically down. Key repeat never calls `press`, so a key held while the room
    // opens is pressed again once the player can move (#8: the first key after joining). A dialog still
    // cancels a held key for good.
    const down = new Map<string, Parameters<typeof intent.press>[0]>();
    const waiting = new Set<string>();

    function pressWaiting() {
        if (!waiting.size || !canMove()) return;
        // `press` can step the room, which calls back here. Empty the set first.
        const sources = [...waiting];
        waiting.clear();
        for (const source of sources) {
            const key = down.get(source);
            if (key) press(key, performance.now(), source);
        }
    }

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
        if (event.metaKey || event.ctrlKey || event.altKey ||
            event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
        const key = event.key.toLowerCase();
        const ready = canMove();
        if (ready) shift = event.shiftKey;
        if (!isMovementKey(key) || event.repeat) {
            if (ready && isMovementKey(key)) event.preventDefault();
            return;
        }
        down.set(keySource(event), key);
        if (!ready) return;
        event.preventDefault();
        press(key, event.timeStamp, keySource(event));
    });
    window.addEventListener("keyup", (event) => {
        down.delete(keySource(event));
        waiting.delete(keySource(event));
        intent.release(keySource(event));
        shift = event.shiftKey;
    });
    // Losing focus means keyup may never arrive, so forget the held keys too.
    const drop = () => { clear(); down.clear(); waiting.clear(); };
    window.addEventListener("blur", drop);
    document.addEventListener("visibilitychange", () => { if (document.hidden) drop(); });

    return {
        onPress(callback: () => void) { notifyPressed = callback; },
        pressTouch: (key: CardinalKey, source: string, timestamp: number) => press(key, timestamp, source),
        releaseTouch: intent.release,
        setTouchRun: (enabled: boolean) => { touchRun = enabled; },
        currentStep(now: number, pendingRetry = false) {
            pressWaiting();
            const step = intent.step(now, shift || touchRun);
            // A modal must cancel a held modifier or a retry even between directional taps.
            if (!step && !shift && !pendingRetry) return;
            if (canMove()) return step;
            clear();
        },
        consumeTap: intent.consumeTap,
        discardTap: intent.discardTap,
        clear,
        /** Press the held movement keys again once the player can move. Call this when a room opens. */
        resumeHeld() { for (const source of down.keys()) waiting.add(source); },
    };
}
