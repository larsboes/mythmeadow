import { species } from "../../domain/species";

/** Independent expectations for the four hybrid pairings. */
export const hybridCases = [
    ["mosskip", "dewfin", "siltwhorl"],
    ["glowmoth", "starowl", "vesperloom"],
    ["cindernewt", "bramblefox", "kilntruffle"],
    ["dewfin", "cindernewt", "kettleskate"],
] as const;

export function speciesId(key: string) {
    const id = species.findIndex((entry) => entry.key === key);
    if (id < 0) throw new Error(`Unknown species: ${key}`);
    return id;
}
