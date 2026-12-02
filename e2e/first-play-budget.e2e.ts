import { measureFirstPlay } from "../scripts/benchmark-first-play";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";

// Shared-runner regression limits. Record the Mac product targets with the standalone benchmark.
const firstPlayBudget = {
    firstMoveMs: 5_500,
    heldP95Ms: 34,
    crossingMaxMs: 120,
    startupBytes: 2 * 1024 ** 2,
} as const;

test.use({ reducedMotion: "no-preference" });

test("Skip intro and the first Willowbank crossing stay within the performance budget", async ({ page, browser }) => {
    const farm = await startFarmServer();
    try {
        const sample = await measureFirstPlay(page, farm.url, "skip");
        console.info("Skip intro performance:", JSON.stringify({ chromium: browser.version(), ...sample }));
        expect.soft(sample.firstMoveMs, "navigation to first painted move").toBeLessThanOrEqual(firstPlayBudget.firstMoveMs);
        expect.soft(sample.held.p95Ms, "p95 frame interval while walking").toBeLessThanOrEqual(firstPlayBudget.heldP95Ms);
        expect.soft(sample.aroundCrossing.maxMs, "longest frame interval around the confirmed seam")
            .toBeLessThanOrEqual(firstPlayBudget.crossingMaxMs);
        expect(sample.startupPayload.encodedBytes, "encoded bytes of completed same-origin responses").toBeGreaterThan(0);
        expect(sample.startupPayload.encodedBytes, "encoded bytes of completed same-origin responses")
            .toBeLessThanOrEqual(firstPlayBudget.startupBytes);
    } finally {
        await farm.close();
    }
});
