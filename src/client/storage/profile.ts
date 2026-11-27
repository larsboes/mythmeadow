import { decodeWardrobe, defaultWardrobe, encodeWardrobe, isCharacter, type Wardrobe } from "../../domain/characters";
import { homesteadIntent } from "../../domain/homestead-save";
import { readStorage, writeStorage } from "./local";

export const lookStorageKey = "fablefurrow:wardrobe";
export const profileStorageKey = "fablefurrow:profile";
export const boutiqueStorageKey = "fablefurrow:boutique";
export const savedLooksKey = "fablefurrow:saved-looks";

/** Browser profile; a restored server-only world can exist before a local snapshot does. */
export type SavedProfile = { personal?: number[]; homestead?: unknown; hasHomestead?: true };

export function knowsHomestead(profile: SavedProfile) {
    return profile.hasHomestead === true || Boolean(homesteadIntent(profile.homestead));
}
export type BoutiqueState = { crowns: number; owned: Record<string, number[]> };
export type NamedLook = { name: string; style: Wardrobe };

export function loadLook(): { appearance: number; style: Wardrobe } {
    const raw = readStorage(lookStorageKey);
    if (raw) {
        try {
            const saved = JSON.parse(raw);
            const style = decodeWardrobe(saved?.style);
            if (isCharacter(saved?.appearance) && style) return { appearance: saved.appearance, style };
        } catch { /* ignore malformed storage */ }
    }
    return { appearance: 0, style: { ...defaultWardrobe } };
}

export function saveLookData(appearance: number, style: Wardrobe) {
    writeStorage(lookStorageKey, JSON.stringify({ appearance, style: encodeWardrobe(style) }));
}

export function loadSavedProfile(): SavedProfile {
    const raw = readStorage(profileStorageKey);
    if (raw) {
        try {
            const saved = JSON.parse(raw);
            if (saved && typeof saved === "object") return saved as SavedProfile;
        } catch { /* noop */ }
    }
    return {};
}

export function saveSavedProfile(profile: SavedProfile) {
    return writeStorage(profileStorageKey, JSON.stringify(profile));
}

export function loadBoutique(): BoutiqueState {
    const raw = readStorage(boutiqueStorageKey);
    if (raw) {
        try {
            const saved = JSON.parse(raw);
            if (typeof saved?.crowns === "number" && saved?.owned && typeof saved.owned === "object") {
                return { crowns: saved.crowns, owned: saved.owned };
            }
        } catch { /* ignore */ }
    }
    return { crowns: 600, owned: {} };
}

export function saveBoutiqueState(boutique: BoutiqueState) {
    writeStorage(boutiqueStorageKey, JSON.stringify(boutique));
}

export function readNamedLooks(): NamedLook[] {
    const raw = readStorage(savedLooksKey);
    if (!raw) return [];
    try {
        const entries = JSON.parse(raw);
        if (!Array.isArray(entries)) return [];
        return entries.slice(0, 12).flatMap((entry) => {
            const style = decodeWardrobe(entry?.style);
            return style && typeof entry?.name === "string" ? [{ name: entry.name.slice(0, 32), style }] : [];
        });
    } catch {
        return [];
    }
}

export function writeNamedLooks(list: NamedLook[]) {
    writeStorage(savedLooksKey, JSON.stringify(list.map(({ name, style }) => ({
        name,
        style: encodeWardrobe(style),
    }))));
}

export function persistRestoredCloudState(
    appearance: number,
    encodedStyle: ReturnType<typeof encodeWardrobe>,
    encodedLooks: { name: string; style: ReturnType<typeof encodeWardrobe> }[],
    profile: SavedProfile,
    boutique: BoutiqueState,
) {
    writeStorage(lookStorageKey, JSON.stringify({ appearance, style: encodedStyle }));
    writeStorage(savedLooksKey, JSON.stringify(encodedLooks));
    saveBoutiqueState(boutique);
    saveSavedProfile(profile);
}
