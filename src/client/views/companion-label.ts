import { levelFor, type Creature } from "../../domain/creature-roster";
import { companionName } from "../../domain/progression";

/** Name and short facts for one roster slot. The slot number distinguishes matching individuals. */
export function companionParts(creature: Creature, slot: number) {
    const level = levelFor(creature.xp);
    return {
        name: `${companionName(creature.species, level)} #${slot + 1}`,
        tags: [`Lv. ${level}`, `${creature.xp} XP`, ...creature.shiny ? ["Shiny"] : []],
    };
}

/** A one-line slot label for selects and plain lists. */
export function companionLabel(creature: Creature, slot: number) {
    const { name, tags } = companionParts(creature, slot);
    return [name, ...tags].join(" · ");
}
