import { expect, test } from "./browser-test";
import { sampleFirstPlay } from "./first-play";

const trace = "retain-on-failure";
test.use({ trace });

test("Skip intro reaches a confirmed Willowbank crossing with tracing enabled", async ({ page, browser }) => {
    const sample = await sampleFirstPlay(page, browser.version(), trace);
    const files = await page.evaluate(() => {
        const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
        const keyDown = performance.getEntriesByName("mythmeadow:key-to-movement")[0]!.startTime;
        return resources.filter(entry => entry.startTime <= keyDown && /\.(mesh|paint|part|garment)$|-detail-[^/]+\.webp$/.test(entry.name))
            .map(({ name, startTime, responseEnd }) => ({ path: new URL(name).pathname, startTime, responseEnd }));
    });
    // A look is its paint and its detail image. The parts behind them can serve other looks too.
    const part = (asset: { path: string }) => /\.(part|garment)$/.test(asset.path);
    const looks = files.filter(asset => !part(asset)), parts = files.filter(part);
    const player = looks.filter(asset => asset.path.startsWith("/assets/mira-wayfarer-"));
    const villager = looks.filter(asset => asset.path.startsWith("/assets/mei-in-mira-festival-"));
    // The shared shoe library loads with the player's look.
    const shoes = looks.filter(asset => asset.path.startsWith("/assets/mira-shoes-"));
    expect(shoes.map(asset => asset.path)).toEqual([expect.stringMatching(/\.mesh$/)]);
    expect(looks).toHaveLength(5);
    for (const pair of [player, villager]) {
        expect(pair.some(asset => asset.path.endsWith(".paint"))).toBe(true);
        expect(pair.some(asset => asset.path.endsWith(".webp"))).toBe(true);
    }
    // The villager's look starts only when the player's look is complete.
    const second = Math.min(...villager.map(asset => asset.startTime));
    const before = files.filter(asset => asset.startTime < second);
    expect(before).toEqual(expect.arrayContaining([...player, ...shoes]));
    for (const group of [before, files.filter(asset => asset.startTime >= second)]) expect(group.some(part)).toBe(true);
    expect(parts.length).toBeGreaterThan(20);
    expect(Math.max(...before.map(asset => asset.responseEnd))).toBeLessThanOrEqual(second);
    expect(Math.max(...files.map(asset => asset.responseEnd))).toBeLessThanOrEqual(sample.firstMoveMs);
});
