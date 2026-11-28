import type { World } from "@dylanebert/shallot/ecs";
import { canBreedCreature, hatch, incubate, nearBreedingSpot, type EggProgress } from "../domain/breeding";
import { addCreature, ROSTER_CAP } from "../domain/creature-roster";
import { nextCreatureRoll } from "./creature-random";
import { readRoster, writeRoster } from "./creature-state";
import { currentShinyBonus } from "./garden-state";
import { Avatar, GardenPlots, Incubation, Plot } from "./schema";

/** Lay a single egg from two distinct eligible slots at the farm cottage path. */
export function applyBreed(world: World, seat: number, tick: number, first: number, second: number) {
    const { zone, x, z } = world.get(seat, Avatar)!;
    if (first === second || world.has(seat, Incubation) || !nearBreedingSpot(zone, x, z)) return;
    const { entries } = readRoster(world, seat);
    const a = entries[first], b = entries[second];
    if (!a || !b || !canBreedCreature(a) || !canBreedCreature(b)) return;
    restoreEgg(world, seat, tick, { parents: [a.species, b.species] });
}

/** Rebase portable progress onto the current room tick. */
export function restoreEgg(world: World, seat: number, tick: number, progress: { parents: EggProgress["parents"]; ticksLeft?: number }) {
    const { hatchTick } = incubate(progress.parents, tick, progress.ticksLeft);
    world.add(seat, Incubation, { first: progress.parents[0], second: progress.parents[1], hatchTick });
}

/** Report the remaining ticks at the confirmed snapshot, never an absolute room deadline. */
export function readEggProgress(world: World, seat: number, tick: number): EggProgress | undefined {
    const row = world.get(seat, Incubation);
    if (row) return { parents: [row.first, row.second], ticksLeft: Math.max(0, row.hatchTick - tick) };
}

/** Run after intents and before replication, even when nobody sends an operation. */
export function hatchEggs(world: World) {
    const tick = world.time.fixedTick;
    for (const seat of world.query([Incubation])) {
        const { first, second, hatchTick } = world.get(seat, Incubation)!;
        if (tick < hatchTick) continue;
        const roster = readRoster(world, seat);
        if (roster.entries.length >= ROSTER_CAP) continue;
        const [plot] = world.query([Plot, GardenPlots]);
        if (plot === undefined) return;
        const egg = incubate([first, second], hatchTick, 0);
        const newborn = hatch(egg, tick, nextCreatureRoll(world), currentShinyBonus(world, seat, plot))!;
        writeRoster(world, seat, addCreature(roster, newborn.species, newborn.shiny)!);
        world.remove(seat, Incubation);
    }
}
