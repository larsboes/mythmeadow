import type { World } from "@dylanebert/shallot/ecs";
import type { CreatureRoster } from "../domain/creature-roster";
import type { PathKey } from "../domain/valley-events";
import { readRoster } from "./creature-state";
import { Avatar, Inventory, PlayerStats, Story } from "./schema";

/** Everything a valley action handler reads, gathered once per operation. */
export type ValleyContext = {
    readonly world: World;
    readonly seat: number;
    readonly plot: number;
    readonly tick: number;
    readonly requestId: number;
    readonly action: number;
    /** Operation arguments after the action id; their meaning depends on the action. */
    readonly dx: number;
    readonly dz: number;
    readonly values: readonly number[];
    readonly x: number;
    readonly z: number;
    readonly zone: number;
    /** 1 while the seat stands on a rope-bridge deck above (x, z). */
    readonly deck: number;
    readonly inventory: Readonly<ReturnType<typeof readInventory>>;
    readonly roster: CreatureRoster;
    readonly story: Readonly<ReturnType<typeof readStory>>;
};

/** A handler for one action id. Handlers validate their own preconditions and do nothing when one fails. */
export type ValleyHandler = (ctx: ValleyContext) => void;

const readInventory = (world: World, seat: number) => world.get(seat, Inventory)!;
const readStory = (world: World, plot: number) => world.get(plot, Story)!;

/** Read the seat and plot after validation; omitted arguments belong to actions that do not use them. */
export function valleyContext(world: World, seat: number, plot: number, tick: number, values: readonly number[], requestId: number): ValleyContext {
    const [action = -1, dx = 0, dz = 0] = values;
    const { x, z, zone, deck } = world.get(seat, Avatar)!;
    return {
        world, seat, plot, tick, requestId, action, dx, dz, values, x, z, zone, deck,
        inventory: readInventory(world, seat),
        roster: readRoster(world, seat),
        story: readStory(world, plot),
    };
}

/** Grant affinity path points and valley rank XP to a player seat. */
export function grantPath(world: World, seat: number, field: PathKey, pts: number, rxp = 10) {
    const stats = world.get(seat, PlayerStats)!;
    const store = world.storage(PlayerStats);
    store[field].set(seat, stats[field] + pts);
    store.rankXp.set(seat, stats.rankXp + rxp);
}

/** Bond keys in `VALLEY_NPCS` order. */
export const NPC_KEYS = ["iona", "ellis", "vera", "coop"] as const;
