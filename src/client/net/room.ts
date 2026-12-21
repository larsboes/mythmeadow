import { isDialogOpen } from "../ui/modal";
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
    let joining = false;
    let joinTap: { key: Parameters<typeof intent.press>[0]; source: string; running: boolean } | undefined;

    function press(key: Parameters<typeof intent.press>[0], timestamp: number, source?: string) {
        if (!canMove()) return false;
        joinTap = undefined;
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
        if (joining && isDialogOpen(document)) return;
        const source = keySource(event);
        down.set(source, key);
        if (!ready && !joining) return;
        event.preventDefault();
        if (joining) joinTap = { key, source, running: event.shiftKey };
        else press(key, event.timeStamp, source);
    });
    window.addEventListener("keyup", (event) => {
        down.delete(keySource(event));
        intent.release(keySource(event));
        shift = event.shiftKey;
    });
    // Losing focus means keyup may never arrive, so forget the held keys too.
    const drop = () => { clear(); down.clear(); joinTap = undefined; };
    window.addEventListener("blur", drop);
    document.addEventListener("visibilitychange", () => { if (document.hidden) drop(); });

    return {
        onPress(callback: () => void) { notifyPressed = callback; },
        pressTouch: (key: CardinalKey, source: string, timestamp: number) => press(key, timestamp, source),
        releaseTouch: intent.release,
        setTouchRun: (enabled: boolean) => { touchRun = enabled; },
        currentStep(now: number, pendingRetry = false) {
            // Age a released join tap from the first confirmed frame, not from the network wait.
            if (joinTap) {
                const { key, source, running } = joinTap;
                joinTap = undefined;
                if (canMove()) {
                    intent.press(key, running, now, source);
                    intent.release(source);
                }
            }
            const step = intent.step(now, shift || touchRun);
            // A modal must cancel a held modifier or a retry even between directional taps.
            if (!step && !shift && !pendingRetry) return;
            if (canMove()) return step;
            clear();
        },
        consumeTap: intent.consumeTap,
        discardTap: intent.discardTap,
        frame: intent.frame,
        clear,
        /** Buffer only the latest direction during admission. A failed join must not seed a retry. */
        setJoining(value: boolean) {
            joining = value;
            joinTap = undefined;
        },
        /** Rebuild held directions without sending until the first room update. */
        resumeHeld() {
            joining = false;
            if (down.size) joinTap = undefined;
            for (const [source, key] of down) intent.press(key, shift || touchRun, performance.now(), source);
        },
    };
}
