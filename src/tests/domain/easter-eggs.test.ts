import { describe, expect, test } from "bun:test";
import { createEasterEggTracker, KONAMI_SEQUENCE, TITLE_TAP_THRESHOLD } from "../../domain/easter-eggs";

describe("easter-egg tracker", () => {
    test("Konami code triggers once per full sequence and resets on mismatch", () => {
        const tracker = createEasterEggTracker();
        for (const key of KONAMI_SEQUENCE.slice(0, -1)) {
            expect(tracker.onKey(key)).toBeUndefined();
        }
        expect(tracker.onKey("A")).toEqual({ type: "konami" });

        // Mismatch partway through resets progress cleanly.
        expect(tracker.onKey("ArrowUp")).toBeUndefined();
        expect(tracker.onKey("ArrowUp")).toBeUndefined();
        expect(tracker.onKey("x")).toBeUndefined();
        expect(tracker.onKey("ArrowDown")).toBeUndefined();
    });

    test("secret phrases trigger their cozy responses without interfering with movement keys", () => {
        const tracker = createEasterEggTracker();
        expect(tracker.onKey("i")).toBeUndefined();
        expect(tracker.onKey("o")).toBeUndefined();
        expect(tracker.onKey("n")).toBeUndefined();
        const hit = tracker.onKey("a");
        expect(hit?.type).toBe("phrase");
        if (hit?.type === "phrase") {
            expect(hit.phrase).toBe("iona");
            expect(hit.message).toContain("Iona:");
        }
    });

    test("tapping the title five times cycles through valley whispers", () => {
        const tracker = createEasterEggTracker();
        for (let i = 0; i < TITLE_TAP_THRESHOLD - 1; i++) {
            expect(tracker.onTitleTap()).toBeUndefined();
        }
        const first = tracker.onTitleTap();
        expect(first?.message).toContain("Valley Whisper:");

        for (let i = 0; i < TITLE_TAP_THRESHOLD - 1; i++) {
            expect(tracker.onTitleTap()).toBeUndefined();
        }
        const second = tracker.onTitleTap();
        expect(second?.message).toContain("Valley Whisper:");
        expect(second?.message).not.toBe(first?.message);
    });
});
