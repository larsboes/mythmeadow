import { encodeWardrobe } from "../../domain/characters";
import { saveHomestead } from "../../domain/homestead-save";
import { encodePersonal } from "../../domain/personal-save";
import type { FarmSnapshot } from "../../game/schema";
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
        const { training, stats, bonds } = snapshot;
        const personal = encodePersonal({
            crops: snapshot.crops, dishes: snapshot.dishes, dishBag: snapshot.dishBag, ...stats,
            iona: bonds.iona, ellis: bonds.ellis, vera: bonds.vera, coop: bonds.coop, partnerBond: bonds.partner,
            owned: training.owned, partner: training.partner,
            mossXp: training.mossXp, glowXp: training.glowXp, cinderXp: training.cinderXp,
            dewXp: training.dewXp, foxXp: training.foxXp, owlXp: training.owlXp, caughtTotal: training.caughtTotal,
            notes: bonds.notes, wood: snapshot.wood, seedBag: snapshot.seedBag, charmBag: snapshot.charmBag,
        });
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
