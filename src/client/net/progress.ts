import { encodeWardrobe } from "../../domain/characters";
import { saveHomestead } from "../../domain/homestead-save";
import type { FarmSnapshot } from "../../server/room/schema";
import { saveLookData, saveSavedProfile, type SavedProfile } from "../storage/profile";

/** Only an owned homestead can replace the browser's shared-world fallback. */
export type FarmEntry = "homestead" | "invite" | "replay";

/** Capture durable progress, never predicted movement or temporary replay state. */
export function createProgressSaver(mode: FarmEntry, profile: SavedProfile, report: (saved: boolean) => void, queueSync: () => void) {
    let lastLook = "";
    let lastPersonal = JSON.stringify(profile.personal);
    let lastHomestead = JSON.stringify(profile.homestead);
    let reported = false;

    return (snapshot: FarmSnapshot, own: FarmSnapshot["players"][number]) => {
        if (mode === "replay") return;
        const look = JSON.stringify([own.appearance, encodeWardrobe(own)]);
        if (look !== lastLook) {
            lastLook = look;
            saveLookData(own.appearance, own);
            queueSync();
        }
        const personal = [
            snapshot.crops, snapshot.dishes, snapshot.stats.rankXp,
            snapshot.stats.steward, snapshot.stats.tactician, snapshot.stats.explorer, snapshot.stats.patron,
            snapshot.bonds.iona, snapshot.bonds.ellis, snapshot.bonds.vera, snapshot.bonds.coop, snapshot.bonds.partner,
            snapshot.training.owned, snapshot.training.partner,
            snapshot.training.mossXp, snapshot.training.glowXp, snapshot.training.cinderXp, snapshot.training.dewXp,
            snapshot.training.foxXp, snapshot.training.owlXp, snapshot.training.caughtTotal,
        ];
        if (snapshot.bonds.notes) personal.push(snapshot.bonds.notes);
        const homestead = mode === "homestead" ? saveHomestead(snapshot) : profile.homestead;
        const personalKey = JSON.stringify(personal);
        const worldKey = JSON.stringify(homestead);
        if (reported && personalKey === lastPersonal && worldKey === lastHomestead) return;
        reported = true;
        const syncChanged = personalKey !== lastPersonal;
        lastPersonal = personalKey;
        lastHomestead = worldKey;
        profile.personal = personal;
        if (mode === "homestead") profile.homestead = homestead;
        report(saveSavedProfile(profile));
        if (syncChanged) queueSync();
    };
}
