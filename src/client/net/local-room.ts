import type { Plugin } from "@dylanebert/shallot/app";
import type { World } from "@dylanebert/shallot/ecs";
import { invalidCheckpointReason, readStoredCheckpoint, type Checkpoint } from "../../game/checkpoint";
import type { FarmStore } from "../../game/persistence";
import { sessionProfile } from "../scene-performance";
import { readStorage, writeStorage } from "../storage/local";
import { RoomError } from "./admission";

/** Keyed by the hashed owner id that `withHomesteadPersistence` passes to `claim`. */
const storeKey = (owner: string) => `mythmeadow:solo-homestead:${owner}`;
/** No delay, loss, or duplication: both ends of the link live in this tab. */
const perfectLink = { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 };

function claimLocal(owner: string, canWrite: () => boolean): FarmStore {
    return {
        saved: readStorage(storeKey(owner)),
        write(data) {
            if (!canWrite()) return;
            this.saved = data;
            writeStorage(storeKey(owner), data);
        },
    };
}

/** A solo room that can be paused and handed off without giving up its seat on failure. */
export type LocalRoom = {
    code: string;
    plugin: Plugin;
    credential?: string;
    pause(): Checkpoint | undefined;
    resume(): void;
    dispose(): void;
};

/**
 * Host the room `Game` in this tab through Shallot's same-process `local()` host, so solo play
 * needs no room server. The owner checkpoint uses the same persistence wrapper as the server,
 * backed by localStorage. Friends cannot join a local room.
 */
export async function openLocalRoom(credential: string | undefined): Promise<LocalRoom> {
    const [{ local }, { farm }, { persistCheckpoint, withHomesteadPersistence }] = await Promise.all([
        import("@dylanebert/shallot/multiplayer"),
        import("../../game/farm"),
        import("../../game/persistence"),
    ]);
    let authority: World | undefined;
    let store: FarmStore | undefined;
    let paused = false;
    const game = withHomesteadPersistence({
        ...farm,
        onCreate(world) {
            farm.onCreate?.(world);
            authority = world;
        },
    }, (owner) => store = claimLocal(owner, () => !paused), Date.now);
    const host = await local(game, {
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
            if (!paused) {
                const started = sessionProfile ? performance.now() : 0;
                host.pump(Math.max(0, now - last) / 1000);
                if (sessionProfile) {
                    sessionProfile.pumps++;
                    sessionProfile.pumpMs += performance.now() - started;
                }
            }
            last = now;
            frame = requestAnimationFrame(pump);
        };
        frame = requestAnimationFrame(pump);
        addEventListener("pagehide", dispose);
        return {
            code: seat.code, plugin: seat.plugin, credential, dispose,
            pause() {
                if (authority) persistCheckpoint(authority);
                // Leaving the old room must not write a newer local copy after a successful handoff.
                paused = true;
                return readStoredCheckpoint(store?.saved ?? null);
            },
            resume() { paused = false; },
        };
    } catch (error) {
        dispose();
        if (store && store.saved !== null && !readStoredCheckpoint(store.saved)) throw new RoomError(invalidCheckpointReason);
        throw error;
    }
}
