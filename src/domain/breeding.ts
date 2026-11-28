import { levelFor, type Creature } from "./creature-roster";
import { GardenStage, gardenValue } from "./garden";
import { isLegendarySpecies } from "./legendary";
import { STARBLOOM_SEED } from "./map";
import { SPAWN_TILES } from "./regions/home-farm";
import { species, type Affinity } from "./species";
import { TICKS_PER_SECOND, WORLD_EVENT_THRESHOLD, type PathKey } from "./valley-events";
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

/** Bonuses are added as probabilities, not multipliers of the base odds. */
export const SHINY_BOOSTS = {
    garden: { seed: STARBLOOM_SEED, perPlant: 1 / 128 },
    path: { key: "explorer" satisfies PathKey, points: WORLD_EVENT_THRESHOLD, bonus: 1 / 64 },
    cap: 1 / 32,
} as const;

/** Derive both sources and the capped bonus from the current garden and this seat's path points. */
export function shinyBoost(garden: readonly number[], stats: Readonly<Record<PathKey, number>>) {
    const { garden: plant, path, cap } = SHINY_BOOSTS;
    const ripe = gardenValue(plant.seed, GardenStage.Ripe);
    const mature = garden.filter((plot) => plot === ripe).length;
    const gardenBonus = mature * plant.perPlant;
    const pathBonus = stats[path.key] >= path.points ? path.bonus : 0;
    return { mature, gardenBonus, pathBonus, total: Math.min(cap, gardenBonus + pathBonus) };
}

/** The shiny probability given a successful acquisition and an already capped bonus. */
export function shinyOdds(source: keyof typeof SHINY_ODDS, bonus: number) {
    return SHINY_ODDS[source] + bonus;
}

/** Test the uniform roll against the boosted probability. */
export function rollShiny(source: keyof typeof SHINY_ODDS, roll: number, bonus = 0) {
    return roll < shinyOdds(source, bonus);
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
export function hatch(egg: Egg, tick: number, roll: number, bonus = 0): Creature | undefined {
    if (tick < egg.hatchTick) return;
    const species = breedResult(...egg.parents);
    if (species !== undefined) return { species, xp: 0, shiny: rollShiny("hatch", roll, bonus) };
}
