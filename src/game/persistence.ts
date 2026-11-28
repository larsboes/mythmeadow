import type { World } from "@dylanebert/shallot/ecs";
import type { Game } from "@dylanebert/shallot/multiplayer";
import { validAccountKey } from "../domain/cloud-save";
import { homesteadIntent } from "../domain/homestead-save";
import { SPAWN_TILES, Zone } from "../domain/map";
import { offshoreCheckpoint } from "../domain/offshore";
import { Result } from "../domain/progression";
import { routeTo, valleyAccess, type ValleyPosition } from "../domain/valley-map";
import { readRoster } from "./creature-state";
import { readHomestead, restoreHomestead } from "./homestead";
import { Avatar, CreatureTraining, Inventory, Plot, Restore, Story, Trail } from "./schema";

/** One owner's durable checkpoint: SQLite on the server, localStorage in a solo tab. */
export type FarmStore = { saved: unknown; write(data: string): void };
const saveInterval = 15;
const [homeX, homeZ] = SPAWN_TILES[0];
const home = { zone: Zone.Farm, x: homeX, z: homeZ };

const FarmPersistence = {
    create: () => ({
        bound: false,
        ownerSeat: undefined as number | undefined,
        store: undefined as FarmStore | undefined,
        resume: undefined as ValleyPosition | undefined,
        serialized: "",
        lastTick: -Infinity,
    }),
};

function restoreCheckpoint(world: World, plot: number, seat: number, save: unknown): ValleyPosition | undefined {
    if (!save || typeof save !== "object" || !("resume" in save)) return;
    const resume = save.resume;
    if (!resume || typeof resume !== "object") return;
    const { zone, x, z } = resume as Partial<ValleyPosition>;
    if (typeof zone !== "number" || typeof x !== "number" || typeof z !== "number" || ![zone, x, z].every(Number.isInteger)) return;
    const target = offshoreCheckpoint({ zone, x, z });
    const { market, ferry } = world.get(plot, Trail)!;
    // Validate against the restored world, not client data or the new room's default gates.
    if (!routeTo(home, target, valleyAccess(world.get(plot, Story)!, market, ferry, readRoster(world, seat)))) return;
    const avatar = world.storage(Avatar);
    avatar.zone.set(seat, target.zone);
    avatar.x.set(seat, target.x);
    avatar.z.set(seat, target.z);
    return target;
}

/** Keep the authoritative checkpoint with the same revision-guarded record as the shared world. */
export function withHomesteadPersistence(game: Game, claim: (owner: string) => FarmStore): Game {
    function persist(world: World, force = false) {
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
        const serialized = JSON.stringify({ ...readHomestead(world, plot), resume: state.resume });
        state.lastTick = tick;
        if (serialized === state.serialized) return;
        state.store.write(serialized);
        state.serialized = serialized;
    }

    return {
        ...game,
        async onAuth(credential, signal) {
            if (credential === null) return { playerId: `guest:${crypto.randomUUID()}` };
            if (signal.aborted || !validAccountKey(credential)) return { reason: "Invalid farm owner key." };
            const key = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(credential));
            const owner = Array.from(new Uint8Array(key), (byte) => byte.toString(16).padStart(2, "0")).join("");
            return { playerId: `owner:${owner}` };
        },
        onJoin(world, seat, transport, clientId, playerId) {
            game.onJoin?.(world, seat, transport, clientId, playerId);
            const state = world.resource(FarmPersistence);
            if (state.bound || world.get(seat, Avatar)?.slot !== 0) return;
            state.bound = true;
            if (!playerId?.startsWith("owner:")) return;
            const [plot] = world.query([Plot, Story]);
            if (plot === undefined) return;
            state.ownerSeat = seat;
            state.store = claim(playerId.slice(6));
            const saved = homesteadIntent(state.store.saved);
            if (!saved) return;
            restoreHomestead(world, plot, saved);
            world.add(plot, Restore, { homestead: 1 });
            state.resume = restoreCheckpoint(world, plot, seat, state.store.saved);
            state.serialized = JSON.stringify({ ...readHomestead(world, plot), resume: state.resume });
        },
        onSend(world, ...args) {
            game.onSend?.(world, ...args);
            persist(world);
        },
        onLeave(world, seat, ...args) {
            game.onLeave?.(world, seat, ...args);
            persist(world, true);
            const state = world.resource(FarmPersistence);
            if (state.ownerSeat === seat) state.ownerSeat = undefined;
        },
    };
}
