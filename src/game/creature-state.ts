import type { World } from "@dylanebert/shallot/ecs";
import { activeCreature, creatureSlots, packCreature, unpackRoster, type CreatureRoster } from "../domain/creature-roster";
import type { Training } from "../domain/progression";
import { Avatar, CreatureTraining, encounterFields, EncounterWins, LegendaryRecord, Roster } from "./schema";

/** Read the seat's private roster, not the public companion projection. */
export function readRoster(world: World, seat: number): CreatureRoster {
    const row = world.get(seat, Roster)!;
    return unpackRoster(row.activeSlot, creatureSlots.slice(0, row.count).map((key) => row[key]))!;
}

/** Persist occupied slots and mirror only the active species and shiny flag onto the avatar. */
export function writeRoster(world: World, seat: number, roster: CreatureRoster) {
    const row = world.get(seat, Roster)!;
    const store = world.storage(Roster);
    for (let i = 0; i < Math.max(row.count, roster.entries.length); i++) {
        const key = creatureSlots[i]!;
        const creature = roster.entries[i];
        const word = creature ? packCreature(creature) : 0;
        if (word !== row[key]) store[key].set(seat, word);
    }
    if (row.count !== roster.entries.length) store.count.set(seat, roster.entries.length);
    if (row.activeSlot !== roster.activeSlot) store.activeSlot.set(seat, roster.activeSlot);
    const active = activeCreature(roster);
    const avatar = world.get(seat, Avatar)!;
    const activeCompanion = active ? active.species + 1 : 0;
    const companionShiny = Number(active?.shiny ?? false);
    if (avatar.activeCompanion !== activeCompanion) world.storage(Avatar).activeCompanion.set(seat, activeCompanion);
    if (avatar.companionShiny !== companionShiny) world.storage(Avatar).companionShiny.set(seat, companionShiny);
}

/** Assemble the pure training state from the seat's replicated components. */
export function readTraining(world: World, seat: number): Training {
    const wins = world.get(seat, EncounterWins)!;
    const earned = encounterFields.flatMap((key, id) => wins[key] ? [id] : []);
    return { ...world.get(seat, CreatureTraining)!, roster: readRoster(world, seat), earned, legendary: world.get(seat, LegendaryRecord)! };
}

/** Write training results, updating roster and encounter wins only when they changed. */
export function writeTraining(world: World, seat: number, before: Training, next: Training) {
    const { roster, earned, legendary, ...battle } = next;
    world.add(seat, CreatureTraining, battle);
    if (legendary !== before.legendary) world.add(seat, LegendaryRecord, legendary);
    if (roster !== before.roster) writeRoster(world, seat, roster);
    if (earned !== before.earned) {
        const wins = world.storage(EncounterWins);
        for (const id of earned) if (!before.earned.includes(id)) wins[encounterFields[id]!].set(seat, 1);
    }
}
