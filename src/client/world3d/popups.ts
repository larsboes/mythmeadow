export type PopupTone = "wood" | "seed" | "charm" | "gold" | "forage";

/** A reward note over a world tile. The 3D labels draw it until `NOTE_DURATION_MS` in `scene.ts` has passed. */
export type FloatingPopup = {
    text: string;
    tone: PopupTone;
    x: number;
    z: number;
    startedAt: number;
    stack: number;
};

/** The most notes kept. Older notes have faded by the time this many have queued. */
const MAX_POPUPS = 8;

/** Queue a reward note above a world tile, and stack notes that arrive together. */
export function addLootPopup(popups: FloatingPopup[], text: string, tone: PopupTone, x: number, z: number, now: number) {
    const recent = popups.filter((p) => now - p.startedAt < 450).length;
    popups.push({ text, tone, x, z, startedAt: now, stack: recent });
    if (popups.length > MAX_POPUPS) popups.splice(0, popups.length - MAX_POPUPS);
}
