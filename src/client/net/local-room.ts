import type { Plugin } from "@dylanebert/shallot/app";
import type { FarmStore } from "../../game/persistence";
import { readStorage, writeStorage } from "../storage/local";

/** Keyed by the hashed owner id that `withHomesteadPersistence` passes to `claim`. */
const storeKey = (owner: string) => `fablefurrow:solo-homestead:${owner}`;
/** No delay, loss, or duplication: both ends of the link live in this tab. */
const perfectLink = { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 };

function claimLocal(owner: string): FarmStore {
    const raw = readStorage(storeKey(owner));
    let saved: unknown;
    try {
        saved = raw ? JSON.parse(raw) : undefined;
    } catch {
        saved = undefined;
    }
    return { saved, write: (data) => { writeStorage(storeKey(owner), data); } };
}

export type LocalRoom = { code: string; plugin: Plugin; dispose(): void };

/**
 * Host the room `Game` in this tab through Shallot's same-process `local()` host, so solo play
 * needs no room server. The owner checkpoint uses the same persistence wrapper as the server,
 * backed by localStorage. Friends cannot join a local room.
 */
export async function openLocalRoom(credential: string | undefined): Promise<LocalRoom> {
    const [{ local }, { farm }, { withHomesteadPersistence }] = await Promise.all([
        import("@dylanebert/shallot/multiplayer"),
        import("../../game/farm"),
        import("../../game/persistence"),
    ]);
    const host = await local(withHomesteadPersistence(farm, claimLocal), {
        rooms: true, seed: crypto.getRandomValues(new Uint32Array(1))[0]!, faults: perfectLink,
    });
    let frame = 0;
    let disposed = false;
    let seat: Awaited<ReturnType<typeof host.join>> | undefined;
    const dispose = () => {
        if (disposed) return;
        disposed = true;
        cancelAnimationFrame(frame);
        removeEventListener("pagehide", dispose);
        // Leaving runs the room's onLeave, which writes the final checkpoint. Disposing the host alone does not.
        try {
            seat?.leave();
        } finally {
            host.dispose();
        }
    };
    try {
        seat = await host.join(undefined, undefined, credential);
        // The room advances only while the tab draws frames, so a hidden tab pauses the world.
        let last = performance.now();
        const pump = (now: number) => {
            host.pump(Math.max(0, now - last) / 1000);
            last = now;
            frame = requestAnimationFrame(pump);
        };
        frame = requestAnimationFrame(pump);
        addEventListener("pagehide", dispose);
        return { code: seat.code, plugin: seat.plugin, dispose };
    } catch (error) {
        dispose();
        throw error;
    }
}
