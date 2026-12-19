import type { Page } from "@playwright/test";

export type ReturnWalk = { legs: number; sprint: boolean };

type TraceWindow = typeof window & { finishLeg(): {
    tile: string | undefined; frames: number; maxGapMs: number; over25Ms: number;
    corrections: number; keyMs: number[]; keyToSendMs: number[]; jobs: string[];
    gaps: { ms: number; duringJob: boolean }[];
} };

/**
 * Record frame gaps and 3D district work on successive legs of the first-play route. A leg's `jobs` lists
 * each district terrain mesh and each district dressing that finished during it. Needs `?perf=1`.
 */
export async function traceReturns(page: Page) {
    await page.addInitScript(() => {
        let gaps: { start: number; end: number }[] = [];
        let previous: number | undefined, frames = 0, maxGap = 0, over25Ms = 0;
        function tick(now: number) {
            if (previous !== undefined) {
                frames++;
                const gap = now - previous;
                maxGap = Math.max(maxGap, gap);
                if (gap > 25) {
                    over25Ms++;
                    gaps.push({ start: previous, end: now });
                }
            }
            previous = now;
            requestAnimationFrame(tick);
        }
        window.addEventListener("keydown", function start(event) {
            if (event.code === "ArrowDown") {
                window.removeEventListener("keydown", start);
                requestAnimationFrame(tick);
            }
        });
        let since = 0;
        (window as TraceWindow).finishLeg = () => {
            const entries = (name: string) => performance.getEntriesByName(`mythmeadow:${name}`, "measure")
                .filter(entry => entry.startTime + entry.duration >= since) as PerformanceMeasure[];
            const work = [...entries("district-mesh").map(entry => ["mesh", entry] as const),
                ...entries("district-dress").map(entry => ["dress", entry] as const)];
            const result = {
                jobs: work.map(([kind, entry]) => `${entry.detail.district}:${kind}`),
                keyMs: entries("key-to-movement").map(e => Math.round(e.duration * 10) / 10),
                keyToSendMs: entries("key-to-send").map(e => Math.round(e.duration * 10) / 10),
                gaps: gaps.map(({ start, end }) => ({
                    ms: Math.round(end - start),
                    duringJob: work.some(([, e]) => e.startTime < end && e.startTime + e.duration > start),
                })),
                tile: document.querySelector<HTMLElement>("#place-name")?.dataset.tile,
                frames, maxGapMs: Math.round(maxGap * 10) / 10, over25Ms,
                corrections: entries("movement-preview-correction").length,
            };
            since = performance.now();
            previous = undefined;
            gaps = [];
            frames = maxGap = over25Ms = 0;
            return result;
        };
    });
    const finish = () => page.evaluate(() => (window as TraceWindow).finishLeg());
    return async ({ legs: returns, sprint }: ReturnWalk) => {
        const legs = [await finish()];
        if (sprint) await page.keyboard.down("Shift");
        for (let i = 0; i < returns; i++) {
            const key = i % 2 ? "ArrowDown" : "ArrowUp";
            const tile = i % 2 ? "1:6:3" : "0:3:4";
            await page.keyboard.down(key);
            try {
                await page.waitForFunction(target => document.querySelector<HTMLElement>("#place-name")?.dataset.tile === target,
                    tile, { timeout: 12_000 });
            } finally {
                await page.keyboard.up(key);
            }
            const leg = await finish();
            if (leg.tile !== tile || !leg.frames) throw new Error(`Incomplete ${key} leg: ${JSON.stringify(leg)}`);
            legs.push(leg);
        }
        if (sprint) await page.keyboard.up("Shift");
        return legs;
    };
}
