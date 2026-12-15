import type { World } from "@dylanebert/shallot/ecs";
import type { Game } from "@dylanebert/shallot/multiplayer";
import { validAccountKey, validCohostGrant } from "../domain/cloud-save";
import { SPAWN_TILES, Zone } from "../domain/map";
import { offshoreCheckpoint } from "../domain/offshore";
import { Result } from "../domain/progression";
import { routeTo, valleyAccess, type ValleyPosition } from "../domain/valley-map";
import { CheckpointLoader, invalidCheckpointReason, prefersSoloCheckpoint, readStoredCheckpoint } from "./checkpoint";
import { readRoster } from "./creature-state";
import { loadHomestead, readHomestead } from "./homestead";
import { Avatar, CreatureTraining, Inventory, Plot, Story, Trail } from "./schema";

/**
 * One owner's durable checkpoint bytes. Null indicates a missing record.
 * `write` returns false once a newer claim of the same homestead has superseded this room.
 */
export type FarmStore = { saved: string | null; write(data: string): boolean | void };
/** Maps a live co-host grant token to the hashed owner id it reopens. */
export type CohostResolver = (token: string) => string | undefined;
export const revokedCohostReason = "This co-host invite was revoked.";
const saveInterval = 15;
const [homeX, homeZ] = SPAWN_TILES[0];
const home = { zone: Zone.Farm, x: homeX, z: homeZ };

const FarmPersistence = {
    create: () => ({
        bound: false,
        initialSeat: undefined as number | undefined,
        ownerSeat: undefined as number | undefined,
        store: undefined as FarmStore | undefined,
        now: undefined as undefined | (() => number),
        superseded: false,
        resume: undefined as ValleyPosition | undefined,
        serialized: "",
        lastTick: -Infinity,
    }),
};

function restoreCheckpoint(world: World, plot: number, seat: number, resume?: ValleyPosition): ValleyPosition | undefined {
    const target = resume && offshoreCheckpoint(resume);
    const { market, ferry } = world.get(plot, Trail)!;
    // Validate against the restored world, not client data or the new room's default gates.
    const safe = target && routeTo(home, target, valleyAccess(world.get(plot, Story)!, market, ferry, readRoster(world, seat)))
        ? target : undefined;
    const { zone, x, z } = safe ?? home;
    const avatar = world.storage(Avatar);
    avatar.zone.set(seat, zone);
    avatar.x.set(seat, x);
    avatar.z.set(seat, z);
    return safe;
}

function readWorldCheckpoint(world: World, plot: number, resume?: ValleyPosition) {
    return { ...readHomestead(world, plot), resume };
}

/** True once a newer claim of this room's homestead stopped its saves. */
export function checkpointSuperseded(world: World) {
    return world.resource(FarmPersistence).superseded;
}

/** Flush the current authoritative checkpoint before handing a solo world to the server. */
export function persistCheckpoint(world: World, force = true) {
    const state = world.resource(FarmPersistence);
    const tick = world.time.fixedTick;
    if (!state.store || (!force && tick - state.lastTick < saveInterval)) return;
    const [plot] = world.query([Plot, Story]);
    if (plot === undefined) return;
    const seat = state.ownerSeat;
    if (seat !== undefined && world.get(seat, Inventory)?.selected && world.get(seat, CreatureTraining)?.result !== Result.Active) {
        const { zone, x, z } = world.get(seat, Avatar)!;
        state.resume = offshoreCheckpoint({ zone, x, z });
    }
    // Don't create a save for someone who disconnected before picking a character.
    if (!state.resume && !state.serialized) return;
    const checkpoint = readWorldCheckpoint(world, plot, state.resume);
    const serialized = JSON.stringify(checkpoint);
    state.lastTick = tick;
    if (serialized === state.serialized) return;
    if (state.store.write(JSON.stringify({ ...checkpoint, writtenAt: state.now!() })) === false) {
        // Another host reopened this homestead. Its room owns the checkpoint now; stop writing here.
        state.store = undefined;
        state.superseded = true;
        return;
    }
    state.serialized = serialized;
}

/** Keep the authoritative checkpoint with the same revision-guarded record as the shared world. */
export function withHomesteadPersistence(game: Game, claim: (owner: string) => FarmStore, now: () => number,
    resolveCohost?: CohostResolver): Game {
    return {
        ...game,
        async onAuth(credential, signal) {
            if (credential === null) return { playerId: `guest:${crypto.randomUUID()}` };
            if (resolveCohost && validCohostGrant(credential)) {
                // A co-host session claims and writes the owner's record, as the owner decided on 2026-12-15.
                const owner = signal.aborted ? undefined : resolveCohost(credential);
                return owner ? { playerId: `owner:${owner}` } : { reason: revokedCohostReason };
            }
            if (signal.aborted || !validAccountKey(credential)) return { reason: "Invalid farm owner key." };
            const key = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(credential));
            const owner = Array.from(new Uint8Array(key), (byte) => byte.toString(16).padStart(2, "0")).join("");
            return { playerId: `owner:${owner}` };
        },
        onJoin(world, seat, transport, clientId, playerId) {
            game.onJoin?.(world, seat, transport, clientId, playerId);
            const state = world.resource(FarmPersistence);
            if (state.bound || world.get(seat, Avatar)?.slot !== 0) return;
            const store = playerId?.startsWith("owner:") ? claim(playerId.slice(6)) : undefined;
            const saved = store && readStoredCheckpoint(store.saved);
            if (store && store.saved !== null && !saved) {
                transport.close(1008, invalidCheckpointReason);
                throw new Error(invalidCheckpointReason); // Let Shallot clean up the unadmitted seat.
            }
            state.bound = true;
            state.initialSeat = seat;
            const transfer = world.resource(CheckpointLoader);
            // A legacy import belongs to the original seat's hydration, even in a temporary room.
            transfer.allowsLegacy = (sender) => sender === state.initialSeat && world.get(sender, Inventory)?.selected === 0;
            if (!store) return;
            const [plot] = world.query([Plot, Story]);
            if (plot === undefined) return;
            state.ownerSeat = seat;
            state.now = now;
            state.store = store;
            const restoreSavedResume = () => {
                state.resume = restoreCheckpoint(world, plot, seat, saved?.resume);
                state.serialized = JSON.stringify(readWorldCheckpoint(world, plot, state.resume));
            };
            if (saved) {
                loadHomestead(world, plot, saved.homestead);
                restoreSavedResume();
                if (saved.resume && !state.resume) {
                    // A creature gate may open once the owner loads their personal roster.
                    transfer.profileLoaded = (sender) => {
                        if (sender !== seat) return;
                        transfer.profileLoaded = undefined;
                        if (!world.get(seat, Inventory)?.selected) restoreSavedResume();
                    };
                }
            }

            transfer.load = (sender, solo) => {
                // Accept only during the authenticated owner's initial hydration, after LoadProfile.
                if (sender !== state.ownerSeat || world.get(sender, Inventory)?.selected) return;
                transfer.load = undefined;
                transfer.profileLoaded = undefined;
                if (prefersSoloCheckpoint(solo, saved)) {
                    loadHomestead(world, plot, solo.homestead);
                    state.resume = restoreCheckpoint(world, plot, seat, solo.resume);
                    state.serialized = ""; // Even identical world data may be replacing an older checkpoint.
                } else {
                    restoreSavedResume();
                }
            };
        },
        onSend(world, ...args) {
            game.onSend?.(world, ...args);
            persistCheckpoint(world, false);
        },
        onLeave(world, seat, ...args) {
            game.onLeave?.(world, seat, ...args);
            persistCheckpoint(world);
            const state = world.resource(FarmPersistence);
            if (state.initialSeat === seat) state.initialSeat = undefined;
            if (state.ownerSeat === seat) {
                state.ownerSeat = undefined;
                const transfer = world.resource(CheckpointLoader);
                transfer.load = undefined;
                transfer.profileLoaded = undefined;
            }
        },
    };
}
