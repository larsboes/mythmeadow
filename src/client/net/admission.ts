import { revokedCohostReason } from "../../domain/cloud-save";
import { invalidCheckpointReason } from "../../game/checkpoint";

const admissionTimeoutMs = 10_000;

/** A room failure with a player-facing message, never a socket URL or credential. */
export class RoomError extends Error {}

export const roomUnavailable = () => new RoomError("Could not reach the room server. Please try again.");

/** Count only visible time: a hidden tab can stop drawing while its socket is still open. */
export function roomDeadline() {
    const controller = new AbortController();
    let remaining = admissionTimeoutMs;
    let started: number;
    let timer: number | undefined;

    function update() {
        if (document.hidden) {
            if (timer !== undefined) {
                window.clearTimeout(timer);
                timer = undefined;
                remaining = Math.max(0, remaining - (performance.now() - started));
            }
        } else if (timer === undefined) {
            started = performance.now();
            timer = window.setTimeout(() => {
                // The visibility event and the timer can both be queued when the tab is hidden.
                if (document.hidden) return update();
                cancel();
                controller.abort();
            }, remaining);
        }
    }

    function cancel() {
        window.clearTimeout(timer);
        timer = undefined;
        document.removeEventListener("visibilitychange", update);
    }

    document.addEventListener("visibilitychange", update);
    update();
    return { signal: controller.signal, cancel };
}

/** Reject a hanging WebSocket initialization so Shallot disposes its socket and allows retry. */
export async function waitForRoom<T>(pending: Promise<T>): Promise<T> {
    const deadline = roomDeadline();
    const timedOut = new Promise<never>((_, reject) => {
        deadline.signal.addEventListener("abort", () => reject(roomUnavailable()), { once: true });
    });
    try {
        return await Promise.race([pending, timedOut]);
    } finally {
        deadline.cancel();
    }
}

/** Translate Shallot's close reasons without exposing the WebSocket URL. */
export function roomRefusal(error: unknown): RoomError {
    const reason = error instanceof Error && "reason" in error ? error.reason : undefined;
    switch (reason) {
        case "Room full": return new RoomError("That farm is full. Ask the host when a seat is free.");
        case "Unknown room or invalid intent": return new RoomError("No farm found for that room code. Check the code and try again.");
        case "First seat reserved for creator": return new RoomError("The host hasn't entered this farm yet. Try again in a moment.");
        case "Server full": return new RoomError("The server is full (room limit reached). Try again later.");
        case invalidCheckpointReason: return new RoomError(invalidCheckpointReason);
        case revokedCohostReason: return new RoomError(`${revokedCohostReason} Ask the farm owner for a new link.`);
        default: return roomUnavailable();
    }
}

/** Reserve a private Shallot code; only the creator token can open it. */
export async function reserveFarmRoom(): Promise<{ code: string; creator: string }> {
    const deadline = roomDeadline();
    try {
        const response = await fetch("/rooms", { method: "POST", signal: deadline.signal });
        if (response.status === 503) {
            // The server sends an empty body when only the unclaimed codes are at their limit.
            const refusal: { error?: unknown } | undefined = await response.json().catch(() => undefined);
            if (refusal?.error === "server-full") throw new RoomError("The server is full (room limit reached). Try again later.");
            throw new RoomError("The server cannot open another farm right now. Try again later.");
        }
        if (!response.ok) throw roomUnavailable();
        const data: { code?: unknown; creator?: unknown } = await response.json();
        if (typeof data?.code !== "string" || typeof data?.creator !== "string") throw roomUnavailable();
        return { code: data.code, creator: data.creator };
    } catch (error) {
        throw error instanceof RoomError ? error : roomUnavailable();
    } finally {
        deadline.cancel();
    }
}
