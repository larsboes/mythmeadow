import { emptyRoster } from "../../domain/creature-roster";
import { encodePersonal } from "../../domain/personal-save";

/** Captured with the pre-roster encodePersonal: Mosskip 24 XP, active Bramblefox 10 XP. */
export const legacyPersonal = [4, 0, 53, 8, 5, 2, 0, 15, 0, 0, 0, 0, 17, 4, 24, 0, 0, 0, 10, 0, 2, 0, 3, 1, 0, 1] as const;

/** Fill unrelated current profile fields for tests and disposable scene captures. */
export function personalFixture(progress: Partial<Parameters<typeof encodePersonal>[0]> = {}) {
    return encodePersonal({
        crops: 0, dishBag: 0, rankXp: 0, steward: 0, tactician: 0, explorer: 0, patron: 0,
        iona: 0, ellis: 0, vera: 0, coop: 0, partnerBond: 0, caughtTotal: 0,
        notes: 0, wood: 0, seedBag: 0, charmBag: 0, roster: emptyRoster,
        ...progress,
    });
}
