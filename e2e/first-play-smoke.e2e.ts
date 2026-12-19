import { expect, test } from "./browser-test";
import { sampleFirstPlay } from "./first-play";

const trace = "retain-on-failure";
test.use({ trace });

test("Skip intro reaches a confirmed Willowbank crossing with tracing enabled", async ({ page, browser }) => {
    const sample = await sampleFirstPlay(page, browser.version(), trace);
    const looks = await page.evaluate(() => {
        const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
        const keyDown = performance.getEntriesByName("mythmeadow:key-to-movement")[0]!.startTime;
        return resources.filter(entry => entry.startTime <= keyDown && /\.mesh$|-detail-[^/]+\.webp$/.test(entry.name))
            .map(({ name, startTime, responseEnd }) => ({ path: new URL(name).pathname, startTime, responseEnd }));
    });
    const player = looks.filter(asset => asset.path.startsWith("/assets/mira-wayfarer-"));
    const villager = looks.filter(asset => asset.path.startsWith("/assets/mei-in-mira-festival-"));
    // The shared shoe library loads with the player's fitted mesh.
    const shoes = looks.filter(asset => asset.path.startsWith("/assets/mira-shoes-"));
    expect(shoes.map(asset => asset.path)).toEqual([expect.stringMatching(/\.mesh$/)]);
    expect(looks).toHaveLength(5);
    for (const pair of [player, villager]) {
        expect(pair.some(asset => asset.path.endsWith(".mesh"))).toBe(true);
        expect(pair.some(asset => asset.path.endsWith(".webp"))).toBe(true);
    }
    expect(Math.max(...[...player, ...shoes].map(asset => asset.responseEnd))).toBeLessThanOrEqual(Math.min(...villager.map(asset => asset.startTime)));
    expect(Math.max(...villager.map(asset => asset.responseEnd))).toBeLessThanOrEqual(sample.firstMoveMs);
});
