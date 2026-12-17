import type { DiagnosticsStore } from "@dylanebert/shallot";
import type { Browser, Page } from "@playwright/test";

/** Chromium flags that expose WebGPU to a Playwright browser, as Shallot's own browser tests use them. */
export const webgpuArgs = ["--enable-unsafe-webgpu", "--enable-features=WebGPUDeveloperFeatures", "--enable-gpu"];

type ProcessTime = { id: number; type: string; cpuTime: number };

/** Process CPU seconds per wall second. Never count an entire new process as a phase delta. */
export function cpuRates(before: ProcessTime[], after: ProcessTime[], seconds: number) {
    const totals: Record<string, number> = {};
    if (!(seconds > 0) || before.length !== after.length) throw new Error("Unstable process sample. Repeat after startup.");
    for (const { id, type, cpuTime } of after) {
        const previous = before.find((row) => row.id === id && row.type === type);
        if (!previous || cpuTime < previous.cpuTime) throw new Error("Chromium processes changed during the sample.");
        totals[type] = (totals[type] ?? 0) + (cpuTime - previous.cpuTime) / seconds;
    }
    return totals;
}

type SessionProfile = NonNullable<typeof import("../src/client/scene-performance").sessionProfile>;

/** Wall time inside callbacks, not process CPU time. In a server room no local pump runs. */
export function sessionRates(start: SessionProfile, end: SessionProfile, seconds: number) {
    const updates = end.updates - start.updates;
    const pumps = end.pumps - start.pumps;
    if (!(seconds > 0) || updates <= 0 || pumps < 0 || end.updateMs < start.updateMs || end.pumpMs < start.pumpMs) {
        throw new Error("Missing or reset session counters. Repeat after entering the farm.");
    }
    return { updates, pumps, updateRate: (end.updateMs - start.updateMs) / seconds, pumpRate: (end.pumpMs - start.pumpMs) / seconds };
}

type Sample = { name: string; count: number; sum: number; last: number; time: number };
type Probe = HTMLCanvasElement & {
    diagnostics?: DiagnosticsStore;
    sessionProfile?: SessionProfile;
    finishProfile?: () => { samples: Sample[]; intervals: number[]; seconds: number; start?: SessionProfile; end?: SessionProfile };
};

/** Read Shallot’s bounded rings in-page, before they wrap. GPU results lag by a few frames. */
async function begin(page: Page) {
    await page.evaluate(() => {
        const canvas = document.querySelector<Probe>("#farm-world");
        const store = canvas?.diagnostics;
        if (!canvas || !store) throw new Error("Missing Shallot profiler on the active canvas.");
        const startedAt = performance.now();
        const start = canvas.sessionProfile && { ...canvas.sessionProfile };
        const samples = new Map<string, Sample>();
        const intervals: number[] = [];
        let overflow = false;
        function read(initial = false) {
            for (const row of store!.iter()) {
                const name = row.path.path;
                if (!row.historyLength || name.startsWith("memory/allocations/")) continue;
                const current = row.measurement()!;
                const sample = samples.get(name) ?? { name, count: 0, sum: 0, last: 0, time: -Infinity };
                if (!initial && current.time > sample.time) {
                    let fresh = 0;
                    for (const measurement of row.measurements()) {
                        if (measurement.time <= sample.time) continue;
                        if (name === "frame_time") intervals.push(measurement.value);
                        sample.sum += measurement.value;
                        fresh++;
                    }
                    if (fresh === row.historyLength && sample.count && name === "frame_time") overflow = true;
                    sample.count += fresh;
                }
                sample.last = current.value;
                sample.time = current.time;
                samples.set(name, sample);
            }
        }
        read(true);
        const timer = setInterval(read, 400);
        canvas.finishProfile = () => {
            clearInterval(timer);
            delete canvas.finishProfile;
            read();
            if (overflow) throw new Error("Frame diagnostics wrapped between samples.");
            return { samples: [...samples.values()], intervals, seconds: (performance.now() - startedAt) / 1000, start, end: canvas.sessionProfile };
        };
    });
}

async function report(page: Page) {
    const result = await page.evaluate(() => document.querySelector<Probe>("#farm-world")?.finishProfile?.());
    if (!result) throw new Error("3D view changed during profiling.");
    const { samples, intervals, start, end, seconds } = result;
    if (start && end) {
        const { updates, pumps, updateRate, pumpRate } = sessionRates(start, end, seconds);
        console.log(`Session · ${updates} updates · ${updateRate.toFixed(2)} ms/s client` +
            (pumps ? ` · ${pumps} pumps · ${pumpRate.toFixed(2)} ms/s local host` : " · no local pump"));
    }
    intervals.sort((a, b) => a - b);
    const rows = samples.map(row => ({ ...row, mean: row.count ? row.sum / row.count : 0 }));
    const latest = (name: string) => rows.find(row => row.name === name)?.last;
    const frame = rows.find(row => row.name === "frame_time");
    if (!frame?.count) throw new Error("Shallot did not report frames.");
    const gpu = rows.find(row => row.name === "frame/elapsed_gpu" && row.count);
    const p95 = intervals[Math.floor(intervals.length * 0.95)]!;
    console.log(`Shallot ${frame.count} frames: ${frame.mean.toFixed(2)} ms interval · p95 ${p95.toFixed(2)} ms · ` +
        `max ${intervals.at(-1)!.toFixed(2)} ms · ` +
        (gpu ? `${gpu.mean?.toFixed(3)} ms GPU (${gpu.count} samples)` : "GPU timing unavailable") +
        ` · ${latest("render/gpu_unsampled_frames") ?? "?"} missed since startup`);
    for (const suffix of ["elapsed_gpu", "elapsed_cpu", "indirect"]) {
        const passes = rows.filter(row => row.count && row.name.startsWith("render/") && row.name.endsWith("/" + suffix))
            .sort((a, b) => b.mean - a.mean);
        console.log(`${suffix} (mean): ` + (passes.slice(0, 10).map(row =>
            `${decodeURIComponent(row.name.slice(7, -suffix.length - 1))}=${row.mean.toFixed(3)}`).join(" ") || "unavailable"));
    }
    for (const key of ["bufferBytes", "textureBytes"]) {
        const bytes = latest("memory/" + key);
        if (bytes !== undefined) console.log(`Shallot ${key}: ${(bytes / 1024 ** 2).toFixed(1)} MiB`);
    }
}

/** Measure an isolated browser. The GPU process CPU counter is not GPU execution time. */
export async function measurePhase(browser: Browser, page: Page, profile: boolean, name: string, run: () => Promise<void>) {
    const session = await browser.newBrowserCDPSession();
    const sample = async () => (await session.send("SystemInfo.getProcessInfo")).processInfo;
    try {
        if (profile) await begin(page);
        const before = await sample();
        const start = performance.now();
        await run();
        const seconds = (performance.now() - start) / 1000;
        const rates = cpuRates(before, await sample(), seconds);
        const total = Object.values(rates).reduce((a, b) => a + b, 0);
        console.log(`${name} · ${seconds.toFixed(2)} s · browser tree ${total.toFixed(3)} CPU s/s · ` +
            Object.entries(rates).map(([type, value]) => `${type}=${value.toFixed(3)}`).join(" "));
        if (profile) await report(page);
    } finally {
        await session.detach();
    }
}
