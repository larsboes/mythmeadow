import type { Page } from "@playwright/test";

/** A frame slower than this is a hitch: two missed 60 Hz vsyncs. */
export const hitchMs = 1000 / 60 * 2;
/** Scene work above one 120 Hz frame budget stutters on high-refresh displays even when 60 Hz hides it. */
const slowSceneMs = 1000 / 120;

type Hitch = { atMs: number; ms: number; tile: string };
type WalkProbe = { frames: number[]; hitches: Hitch[]; slow: Hitch[]; tiles: string[]; stop: boolean; observer?: PerformanceObserver };
type WalkWindow = Window & { walkProbe?: WalkProbe };

/** Parse `"ArrowUp:3000,ArrowRight+Shift:1500"`: hold the keys for the given milliseconds, in order. */
export function parseHolds(text: string) {
    return text.split(",").filter(Boolean).map((step) => {
        const match = /^([\w+]+):(\d+)$/u.exec(step.trim());
        if (!match) throw new Error(`--walk needs "<Key>[+Key]:<ms>" steps; got "${step}".`);
        return { keys: match[1]!.split("+"), ms: Number(match[2]) };
    });
}

/**
 * Hold each step's keys and record every animation-frame interval meanwhile. Print the interval
 * percentiles, each hitch and each slow scene frame with the confirmed tile, so it can be tied to a place,
 * and the confirmed tiles in the order the walk reached them.
 */
export async function traceWalk(page: Page, holds: ReturnType<typeof parseHolds>) {
    await page.evaluate((limits) => {
        const probe: WalkProbe = { frames: [], hitches: [], slow: [], tiles: [], stop: false };
        (window as WalkWindow).walkProbe = probe;
        const start = performance.now();
        const tileNow = () => document.querySelector("#place-name")?.getAttribute("data-tile") ?? "?";
        probe.observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                if (entry.name === "mythmeadow:scene-frame" && entry.duration > limits.slow) {
                    probe.slow.push({ atMs: Math.round(entry.startTime - start), ms: Math.round(entry.duration * 10) / 10, tile: tileNow() });
                }
            }
        });
        probe.observer.observe({ type: "measure" });
        let last = start;
        const tick = (now: number) => {
            const ms = now - last;
            last = now;
            probe.frames.push(ms);
            const tile = tileNow();
            if (probe.tiles.at(-1) !== tile) probe.tiles.push(tile);
            if (ms > limits.hitch) probe.hitches.push({ atMs: Math.round(now - start), ms: Math.round(ms), tile: tileNow() });
            if (!probe.stop) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }, { hitch: hitchMs, slow: slowSceneMs });
    for (const { keys, ms } of holds) {
        for (const key of keys) await page.keyboard.down(key);
        await page.waitForTimeout(ms);
        for (const key of keys.toReversed()) await page.keyboard.up(key);
    }
    const { frames, hitches, slow, tiles } = await page.evaluate(() => {
        const probe = (window as WalkWindow).walkProbe!;
        probe.stop = true;
        probe.observer?.disconnect();
        return { frames: probe.frames, hitches: probe.hitches, slow: probe.slow, tiles: probe.tiles };
    });
    const sorted = frames.slice(1).toSorted((a, b) => a - b);
    const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]?.toFixed(1);
    console.log(`Walk frames: ${sorted.length} · p50 ${at(.5)} ms · p95 ${at(.95)} ms · p99 ${at(.99)} ms · ` +
        `max ${sorted.at(-1)?.toFixed(1)} ms · hitches over ${hitchMs.toFixed(1)} ms: ${hitches.length}`);
    for (const { atMs, ms, tile } of hitches) console.log(`  hitch ${ms} ms at ${atMs} ms, tile ${tile}`);
    console.log(`Scene frames over ${slowSceneMs.toFixed(1)} ms (needs ?perf=1, so add --perf): ${slow.length}`);
    for (const { atMs, ms, tile } of slow) console.log(`  scene-frame ${ms} ms at ${atMs} ms, tile ${tile}`);
    console.log(`Confirmed tiles in order: ${tiles.join(" → ")}`);
    console.log(`Walk ended at tile ${await page.locator("#place-name").getAttribute("data-tile")}`);
}
