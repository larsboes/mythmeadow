import { measureFirstPlay } from "../scripts/benchmark-first-play";
import type { Page } from "@playwright/test";
import { expect } from "./browser-test";
import { startFarmServer } from "./farm-server";

// Shared-runner regression limits. Record the Mac product targets with the standalone benchmark.
const firstPlayBudget = {
    firstMoveMs: 5_500,
    heldP95Ms: 34,
    crossingMaxMs: 120,
    startupBytes: 2 * 1024 ** 2,
} as const;

async function blankPageCadence(page: Page) {
    await page.goto("about:blank");
    return page.evaluate(async () => {
        const intervals: number[] = [];
        const target = 90;
        let previous: number | undefined;
        let pending: number;
        await new Promise<void>((done) => {
            const stop = () => {
                clearTimeout(timeout);
                cancelAnimationFrame(pending);
                done();
            };
            const timeout = setTimeout(stop, 4_000);
            function frame(at: number) {
                if (previous !== undefined) intervals.push(at - previous);
                previous = at;
                if (intervals.length < target) pending = requestAnimationFrame(frame);
                else stop();
            }
            pending = requestAnimationFrame(frame);
        });
        intervals.sort((a, b) => a - b);
        return { intervals: intervals.length, complete: intervals.length === target,
            p95Ms: intervals[Math.ceil(intervals.length * .95) - 1] ?? null };
    });
}

/** Use the same workload and limits when comparing browser recording modes. */
export async function checkFirstPlayBudget(page: Page, chromium: string, trace: string) {
    const farm = await startFarmServer({ appRoot: process.env.FABLEFURROW_FIRST_PLAY_BUILD });
    try {
        const sample = await measureFirstPlay(page, farm.url, "skip");
        console.info("Skip intro performance:", JSON.stringify({ trace, chromium, ...sample }));
        expect.soft(sample.firstMoveMs, "navigation to first painted move").toBeLessThanOrEqual(firstPlayBudget.firstMoveMs);
        expect.soft(sample.held.p95Ms, "p95 frame interval while walking").toBeLessThanOrEqual(firstPlayBudget.heldP95Ms);
        expect.soft(sample.aroundCrossing.maxMs, "longest frame interval around the confirmed seam")
            .toBeLessThanOrEqual(firstPlayBudget.crossingMaxMs);
        expect.soft(sample.startupPayload.encodedBytes, "encoded bytes of completed same-origin responses").toBeGreaterThan(0);
        expect.soft(sample.startupPayload.encodedBytes, "encoded bytes of completed same-origin responses")
            .toBeLessThanOrEqual(firstPlayBudget.startupBytes);
        console.info("Blank page cadence after the walk:", JSON.stringify({ trace, ...await blankPageCadence(page) }));
    } finally {
        await farm.close();
    }
}
