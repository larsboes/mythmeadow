import { levelFor, type Creature } from "../../domain/creature-roster";
import { companionName } from "../../domain/progression";

/** A slot label distinguishes individuals even if their species, level, and XP match. */
export function companionLabel(creature: Creature, slot: number) {
    const level = levelFor(creature.xp);
    return `${companionName(creature.species, level)} #${slot + 1} · Lv. ${level} · ${creature.xp} XP${creature.shiny ? " · Shiny" : ""}`;
}
