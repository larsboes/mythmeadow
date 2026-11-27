export const KONAMI_SEQUENCE = [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "b",
    "a",
] as const;

export const EASTER_LANTERN_CROWNS = 77;
export const TITLE_TAP_THRESHOLD = 5;

export type SecretChime = "soft" | "reward" | "fanfare";

export const SECRET_WHISPERS = [
    "Valley Whisper: The orchard scarecrow hums along when no one is looking.",
    "Valley Whisper: Even the turnips know the ferryman's favorite tea.",
    "Valley Whisper: Switch to Retro 2D and listen closely—the chimes go 8-bit.",
    "Valley Whisper: Legend says 77 golden fireflies sleep beneath the Willowbank stones.",
] as const;

export const SECRET_PHRASES: Readonly<Record<string, { message: string; chime: SecretChime }>> = {
    iona: {
        message: "Iona: \"You called? Keep your lantern lit—the valley remembers every kindness.\"",
        chime: "soft",
    },
    boop: {
        message: "Your companion tilts its head, wags happily, and boops your boot.",
        chime: "reward",
    },
    lily: {
        message: "A stray Mistwood lily petal drifts past on the creek breeze.",
        chime: "soft",
    },
};

export type EasterEggTrigger =
    | { type: "konami" }
    | { type: "phrase"; phrase: string; message: string; chime: SecretChime };

const MAX_PHRASE_LEN = Math.max(...Object.keys(SECRET_PHRASES).map((p) => p.length));

/** Pure state machine tracking Konami code, secret typed phrases, and title taps. */
export function createEasterEggTracker() {
    let konamiIndex = 0;
    let phraseBuffer = "";
    let titleTaps = 0;
    let whisperIndex = 0;

    function onKey(rawKey: string): EasterEggTrigger | undefined {
        const normalized = rawKey.length === 1 ? rawKey.toLowerCase() : rawKey;
        const expected = KONAMI_SEQUENCE[konamiIndex];
        if (normalized === expected) {
            konamiIndex++;
            if (konamiIndex === KONAMI_SEQUENCE.length) {
                konamiIndex = 0;
                return { type: "konami" };
            }
        } else {
            konamiIndex = normalized === KONAMI_SEQUENCE[0] ? 1 : 0;
        }

        if (/^[a-z]$/.test(normalized)) {
            phraseBuffer = (phraseBuffer + normalized).slice(-MAX_PHRASE_LEN);
            for (const [phrase, info] of Object.entries(SECRET_PHRASES)) {
                if (phraseBuffer.endsWith(phrase)) {
                    phraseBuffer = "";
                    return { type: "phrase", phrase, ...info };
                }
            }
        } else {
            phraseBuffer = "";
        }
        return undefined;
    }

    function onTitleTap(): { message: string } | undefined {
        titleTaps++;
        if (titleTaps % TITLE_TAP_THRESHOLD !== 0) return undefined;
        const message = SECRET_WHISPERS[whisperIndex % SECRET_WHISPERS.length]!;
        whisperIndex++;
        return { message };
    }

    return { onKey, onTitleTap };
}
