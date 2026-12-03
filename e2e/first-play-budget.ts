import { measureFirstPlay } from "../scripts/benchmark-first-play";
import type { Page } from "@playwright/test";
import { expect } from "./browser-test";
import { firstPlayDisplay } from "./first-play-display";
import { startFarmServer } from "./farm-server";

// Shared-runner regression limits on in-page work. GitHub's GPU-less Linux runners stretch frame
// intervals to 50-167 ms while the scene itself takes under 36 ms (Checks runs 47009984640-47038484293,
// 2026-12-02/03), so frame cadence is a Mac target measured with the standalone benchmark.
const firstPlayBudget = {
    // At device pixel ratio 2 a traced Linux run reached the first move in 6.2 s (Checks run 47049194914).
    firstMoveMs: 8_000,
    sceneFrameP95Ms: 50,
    terrainSliceP95Ms: 25,
    districtPaintMs: 120,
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
        expect(sample.devicePixelRatio, "first-play display density").toBe(firstPlayDisplay.deviceScaleFactor);
        expect.soft(sample.firstMoveMs, "navigation to first painted move").toBeLessThanOrEqual(firstPlayBudget.firstMoveMs);
        const p95 = (name: string) => {
            const work = sample.heldMeasures[name];
            return work && "p95Ms" in work ? work.p95Ms : Infinity; // No samples means the measure stopped reporting.
        };
        expect.soft(p95("scene-frame"), "p95 scene draw while walking")
            .toBeLessThanOrEqual(firstPlayBudget.sceneFrameP95Ms);
        expect.soft(p95("terrain-slice"), "p95 terrain slice while walking")
            .toBeLessThanOrEqual(firstPlayBudget.terrainSliceP95Ms);
        expect.soft(sample.districtPaintMs, "first paint of the district across the confirmed seam")
            .toBeLessThanOrEqual(firstPlayBudget.districtPaintMs);
        expect.soft(sample.startupPayload.encodedBytes, "encoded bytes of completed same-origin responses").toBeGreaterThan(0);
        expect.soft(sample.startupPayload.encodedBytes, "encoded bytes of completed same-origin responses")
            .toBeLessThanOrEqual(firstPlayBudget.startupBytes);
        console.info("Blank page cadence after the walk:", JSON.stringify({ trace, ...await blankPageCadence(page) }));
    } finally {
        await farm.close();
    }
}
