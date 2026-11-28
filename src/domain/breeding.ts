import { levelFor, type Creature } from "./creature-roster";
import { isLegendarySpecies } from "./legendary";
import { SPAWN_TILES } from "./regions/home-farm";
import { species, type Affinity } from "./species";
import { TICKS_PER_SECOND } from "./valley-events";
import { Zone } from "./zone";

export const BREEDING_LEVEL = 4;
export const EGG_TICKS = 20 * TICKS_PER_SECOND;
const [cottageX, cottageZ] = SPAWN_TILES[0];

/** Unordered affinity pairs. Same-affinity and unlisted pairs hatch the first parent's species. */
export const HYBRIDS = [
    ["Meadow", "Water", "siltwhorl"],
    ["Light", "Dusk", "vesperloom"],
    ["Ember", "Meadow", "kilntruffle"],
    ["Water", "Ember", "kettleskate"],
] as const satisfies readonly (readonly [Affinity, Affinity, string])[];

/** The base probability per acquisition, measured against a uniform roll in [0, 1). */
export const SHINY_ODDS = { catch: 1 / 128, hatch: 1 / 64 } as const;

export function rollShiny(source: keyof typeof SHINY_ODDS, roll: number) {
    return roll < SHINY_ODDS[source];
}

type Parents = readonly [first: number, second: number];

/** An egg records parent species in selection order and uses simulation ticks, not wall time. */
export type Egg = { readonly parents: Parents; readonly laidTick: number; readonly hatchTick: number };

/** The portable part of an egg. Room tick numbers are not comparable across reloads. */
export type EggProgress = { readonly parents: Parents; readonly ticksLeft: number };

/** The cottage path reuses the owner's arrival tile and its immediate neighbors. */
export function nearBreedingSpot(zone: number, x: number, z: number) {
    return zone === Zone.Farm && Math.abs(x - cottageX) + Math.abs(z - cottageZ) <= 1;
}

/** Saved eggs and live breeding use the same species restrictions. */
export const canBreedSpecies = (id: number) => species[id] !== undefined && !isLegendarySpecies(id);

export function canBreedCreature(creature: Creature | undefined) {
    return creature !== undefined && canBreedSpecies(creature.species) && levelFor(creature.xp) >= BREEDING_LEVEL;
}

/** Resolve eligible parents to the offspring species ID. */
export function breedResult(a: number, b: number): number | undefined {
    if (!canBreedSpecies(a) || !canBreedSpecies(b)) return;
    const left = species[a]!.affinity, right = species[b]!.affinity;
    const pair = HYBRIDS.find(([x, y]) => (left === x && right === y) || (left === y && right === x));
    return pair ? species.findIndex(({ key }) => key === pair[2]) : a;
}

/** Start a fresh incubation or rebase a saved one onto the room's current tick. */
export function incubate(parents: Parents, tick: number, ticksLeft = EGG_TICKS): Egg {
    const hatchTick = tick + ticksLeft;
    return { parents, hatchTick, laidTick: hatchTick - EGG_TICKS };
}

/** Return a newborn at or after the deadline. Roster capacity is checked by the caller. */
export function hatch(egg: Egg, tick: number, roll: number): Creature | undefined {
    if (tick < egg.hatchTick) return;
    const species = breedResult(...egg.parents);
    if (species !== undefined) return { species, xp: 0, shiny: rollShiny("hatch", roll) };
}
