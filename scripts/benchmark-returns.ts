import type { Page } from "@playwright/test";

type TraceWindow = typeof window & { finishLeg(): {
    tile: string | undefined; frames: number; maxGapMs: number; over25Ms: number;
    draws: number; textures: number; sprites: number; slices: number; bakeMs: number;
    corrections: number; peakRasterBytes: number; keyMs: number[]; keyToSendMs: number[]; worker: number;
    jobs: string[]; gaps: { ms: number; duringBake: boolean }[]; uploadedBytes: number; atlasBytes: number; updates: number;
} };

/** Count actual GL submissions and frame gaps on successive legs of the first-play route. */
export async function traceReturns(page: Page) {
    await page.addInitScript(() => {
        let draws = 0, textures = 0, updates = 0, sprites = 0, uploadedBytes = 0, atlasBytes = 0;
        let gaps: { start: number; end: number }[] = [];
        let previous: number | undefined, frames = 0, maxGap = 0, over25Ms = 0;
        const gl = globalThis.WebGL2RenderingContext?.prototype;
        if (gl) {
            gl.texStorage3D = new Proxy(gl.texStorage3D, {
                apply(fn, receiver, args) {
                    atlasBytes += args[3] * args[4] * args[5] * 4;
                    return Reflect.apply(fn, receiver, args);
                },
            });
            gl.drawArraysInstanced = new Proxy(gl.drawArraysInstanced, {
                apply(fn, receiver, args) { draws++; return Reflect.apply(fn, receiver, args); },
            });
            gl.texImage2D = new Proxy(gl.texImage2D, {
                apply(fn, receiver, args) {
                    textures++;
                    if (args.length === 6) uploadedBytes += args[5].width * args[5].height * 4;
                    return Reflect.apply(fn, receiver, args);
                },
            });
            gl.texSubImage2D = new Proxy(gl.texSubImage2D, {
                apply(fn, receiver, args) {
                    textures++;
                    updates++;
                    if (args.length === 7) uploadedBytes += args[6].width * args[6].height * 4;
                    return Reflect.apply(fn, receiver, args);
                },
            });
            gl.texSubImage3D = new Proxy(gl.texSubImage3D, {
                apply(fn, receiver, args) { sprites++; return Reflect.apply(fn, receiver, args); },
            });
        }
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
        let since = 0, resident = 0;
        (window as TraceWindow).finishLeg = () => {
            const entries = (name: string) => performance.getEntriesByName(`fablefurrow:${name}`, "measure")
                .filter(entry => entry.startTime >= since);
            let peakRasterBytes = resident;
            for (const entry of entries("terrain-residency")) {
                const detail = (entry as PerformanceMeasure).detail;
                resident = detail.rgbaBytes + detail.reducedBytes + detail.bitmapBytes + detail.pendingBytes + (detail.cutBytes ?? 0);
                peakRasterBytes = Math.max(peakRasterBytes, resident);
            }
            const slices = entries("terrain-slice");
            const result = {
                jobs: slices.map(entry => {
                    const { first, last, coverage } = (entry as PerformanceMeasure).detail;
                    if (coverage) return `${first.district}:coverage`;
                    return first ? [first.district, first.tier, last?.district].join(":") : "coverage";
                }),
                worker: performance.getEntriesByName("fablefurrow:terrain-worker-ready").filter(e => e.startTime >= since).length,
                keyMs: entries("key-to-movement").map(e => Math.round(e.duration * 10) / 10),
                keyToSendMs: entries("key-to-send").map(e => Math.round(e.duration * 10) / 10),
                uploadedBytes, atlasBytes, updates,
                gaps: gaps.map(({ start, end }) => ({
                    ms: Math.round(end - start),
                    duringBake: slices.some(e => e.startTime < end && e.startTime + e.duration > start),
                })),
                tile: document.querySelector<HTMLElement>("#place-name")?.dataset.tile,
                frames, maxGapMs: Math.round(maxGap * 10) / 10, over25Ms, draws, textures, sprites,
                slices: slices.length, bakeMs: Math.round(slices.reduce((sum, entry) => sum + entry.duration, 0)),
                corrections: entries("movement-preview-correction").length, peakRasterBytes,
            };
            since = performance.now();
            previous = undefined;
            gaps = [];
            frames = maxGap = over25Ms = draws = textures = updates = sprites = uploadedBytes = 0;
            return result;
        };
    });
    const finish = () => page.evaluate(() => (window as TraceWindow).finishLeg());
    return async (returns: number, zoom: boolean) => {
        const legs = [await finish()];
        if (zoom) {
            for (let step = 0; step < 3; step++) await page.keyboard.press("=");
        }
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
        return legs;
    };
}
