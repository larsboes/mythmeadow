import { species } from "./species";

export const ROSTER_CAP = 24;
const thresholds = [0, 10, 24, 42, 64, 92, 126, 166];
export const TRAINING_XP_CAP = thresholds.at(-1)!;

/** One individual, identified by its slot in the roster, not its species. */
export type Creature = { readonly species: number; readonly xp: number; readonly shiny: boolean };

/** Slots are stable as catches append. An empty roster has active slot zero. */
export type CreatureRoster = { readonly entries: readonly Creature[]; readonly activeSlot: number };
export const emptyRoster: CreatureRoster = { entries: [], activeSlot: 0 };

export function activeCreature(roster: CreatureRoster): Creature | undefined {
    return roster.entries[roster.activeSlot];
}

/** Gates and the species journal care about presence, not which individual is active. */
export function hasSpecies(roster: CreatureRoster, id: number) {
    return roster.entries.some((creature) => creature.species === id);
}

/** Append an untrained individual; selecting it is a separate operation. */
export function addCreature(roster: CreatureRoster, id: number, shiny: boolean): CreatureRoster | undefined {
    if (roster.entries.length >= ROSTER_CAP || !species[id]) return;
    return { ...roster, entries: [...roster.entries, { species: id, xp: 0, shiny }] };
}

/** Select a roster slot; a switch to the current or a missing slot does nothing. */
export function switchCreature(roster: CreatureRoster, slot: number): CreatureRoster | undefined {
    if (!roster.entries[slot] || slot === roster.activeSlot) return;
    return { ...roster, activeSlot: slot };
}

/** Award XP to this individual only, capped at the last level threshold. */
export function grantCreatureXp(roster: CreatureRoster, gain: number): CreatureRoster {
    const active = activeCreature(roster);
    if (!active || gain <= 0 || active.xp >= TRAINING_XP_CAP) return roster;
    const xp = Math.min(TRAINING_XP_CAP, active.xp + gain);
    const entries = roster.entries.slice();
    entries[roster.activeSlot] = { ...active, xp };
    return { ...roster, entries };
}

export function levelFor(xp: number) {
    return thresholds.filter((threshold) => xp >= threshold).length;
}

export function nextLevelXp(xp: number) {
    return thresholds[levelFor(xp)];
}

/** XP gained since the current level began, and the span to the next level. No span at the level cap. */
export function levelProgress(xp: number): { gained: number; span?: number } {
    const level = levelFor(xp);
    const start = thresholds[level - 1]!;
    const next = thresholds[level];
    return { gained: xp - start, span: next === undefined ? undefined : next - start };
}

// Packed u32: bits 0–22 species index, 23–30 XP, 31 shiny. Used by both profiles and ECS.
const speciesMask = 0x7fffff;
const xpShift = 23;
const xpMask = 0xff;
// Saved words would lose XP bits silently if the level table outgrew them.
if (TRAINING_XP_CAP > xpMask) throw new Error("TRAINING_XP_CAP no longer fits the packed creature's 8 XP bits");
export function packCreature(creature: Creature) {
    return (creature.species | (creature.xp << xpShift) | (Number(creature.shiny) << 31)) >>> 0;
}

/** Reject words that do not name a known species or an attainable XP value. */
export function unpackCreature(word: number): Creature | undefined {
    if (!Number.isInteger(word) || word < 0 || word > 0xffffffff) return;
    const id = word & speciesMask;
    const xp = (word >>> xpShift) & xpMask;
    if (!species[id] || xp > TRAINING_XP_CAP) return;
    return { species: id, xp, shiny: Boolean(word >>> 31) };
}

/** The trailing save fields double as the fixed-capacity ECS slot names. */
export const creatureSlots = Array.from({ length: ROSTER_CAP }, (_, i) => `creature${i}` as const);

/** Decode the active slot followed by one word per occupied slot (no padding). */
export function unpackRoster(activeSlot: number, words: readonly number[]): CreatureRoster | undefined {
    if (words.length > ROSTER_CAP || !Number.isInteger(activeSlot) || activeSlot < 0 || activeSlot >= Math.max(1, words.length)) return;
    const entries: Creature[] = [];
    for (const word of words) {
        const creature = unpackCreature(word);
        if (!creature) return;
        entries.push(creature);
    }
    return { entries, activeSlot };
}
