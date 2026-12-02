import { invalidCheckpointReason } from "../../game/checkpoint";

const admissionTimeoutMs = 10_000;

/** A room failure with a player-facing message, never a socket URL or credential. */
export class RoomError extends Error {}

export const roomUnavailable = () => new RoomError("Could not reach the room server. Please try again.");

/** Bound the WebSocket handshake as well as the wait for a confirmed seat. */
export function roomDeadline(): AbortSignal {
    return AbortSignal.timeout(admissionTimeoutMs);
}

/** Reject a hanging WebSocket initialization so Shallot disposes its socket and allows retry. */
export async function waitForRoom<T>(pending: Promise<T>): Promise<T> {
    const deadline = roomDeadline();
    let onTimeout!: () => void;
    const timedOut = new Promise<never>((_, reject) => {
        onTimeout = () => reject(roomUnavailable());
        deadline.addEventListener("abort", onTimeout, { once: true });
    });
    try {
        return await Promise.race([pending, timedOut]);
    } finally {
        deadline.removeEventListener("abort", onTimeout);
    }
}

/** Translate Shallot's close reasons without exposing the WebSocket URL. */
export function roomRefusal(error: unknown): RoomError {
    const reason = error instanceof Error && "reason" in error ? error.reason : undefined;
    switch (reason) {
        case "Room full": return new RoomError("That farm is full. Ask the host when a seat is free.");
        case "Unknown room or invalid intent": return new RoomError("No farm found for that room code. Check the code and try again.");
        case "First seat reserved for creator": return new RoomError("The host hasn't entered this farm yet. Try again in a moment.");
        case "Room limit reached": return new RoomError("The server is full (room limit reached). Try again later.");
        case invalidCheckpointReason: return new RoomError(invalidCheckpointReason);
        default: return roomUnavailable();
    }
}

/** Reserve a private Shallot code; only the creator token can open it. */
export async function reserveFarmRoom(): Promise<{ code: string; creator: string }> {
    try {
        const response = await fetch("/rooms", { method: "POST", signal: roomDeadline() });
        if (response.status === 503) {
            if (await response.text() === "Room limit reached") throw new RoomError("The server is full (room limit reached). Try again later.");
            throw new RoomError("The server cannot open another farm right now. Try again later.");
        }
        if (!response.ok) throw roomUnavailable();
        const data: { code?: unknown; creator?: unknown } = await response.json();
        if (typeof data?.code !== "string" || typeof data?.creator !== "string") throw roomUnavailable();
        return { code: data.code, creator: data.creator };
    } catch (error) {
        throw error instanceof RoomError ? error : roomUnavailable();
    }
}
