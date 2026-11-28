import type { World } from "@dylanebert/shallot/ecs";

/** One gameplay seed per room. Shallot's seeded links simulate transport faults, not gameplay. */
export const CreatureRandom = {
    create: () => ({ seed: crypto.getRandomValues(new Uint32Array(1))[0]! }),
};

/** Mulberry32, advanced only when a creature is actually caught or hatched. */
export function nextCreatureRoll(world: World): number {
    const state = world.resource(CreatureRandom);
    state.seed = (state.seed + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state.seed ^ (state.seed >>> 15), state.seed | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000;
}
