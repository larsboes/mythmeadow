import type { Page } from "@playwright/test";
import { expect, test } from "./browser-test";
import { sampleFirstPlay } from "./first-play";

const trace = "off";
test.use({ trace });

// These limits measure in-page work without Playwright's DOM snapshot recorder.
// Frame cadence is a separate Mac target measured with the standalone benchmark.
const firstPlayBudget = {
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

test("Skip intro and the first Willowbank crossing stay within the performance budget", async ({ page, browser }) => {
    const sample = await sampleFirstPlay(page, browser.version(), trace);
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
});
