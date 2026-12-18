import type { DiagnosticsStore } from "@dylanebert/shallot";
import type { Browser, Page } from "@playwright/test";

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
type SceneProfile = NonNullable<typeof import("../src/client/scene-performance").world3dProfile>;

/** The 3D sync's skip counters over one phase. Each skip is work the sync did not repeat. */
export function sceneLine(start: SceneProfile, end: SceneProfile) {
    const delta = (key: keyof SceneProfile) => end[key] - start[key];
    if (delta("steps") <= 0) throw new Error("The 3D sync did not run during the phase.");
    return `Scene sync · ${delta("steps")} steps · ${delta("skippedWrites")} unchanged writes skipped · ` +
        `${delta("skippedCrownGroups")} distant crown groups skipped`;
}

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

/** Families the report reads from Shallot's profiler. A missing one prints as unavailable, never as zero cost. */
const families = [
    ["frame/elapsed_gpu", "GPU frame time"],
    ["/elapsed_gpu", "GPU pass timings"],
    ["/elapsed_cpu", "CPU system timings"],
    ["/indirect", "indirect commands"],
    ["memory/bufferBytes", "buffer bytes"],
    ["memory/textureBytes", "texture bytes"],
] as const;

const percentile = (sorted: readonly number[], share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!;

/**
 * Format one phase of Shallot counters. `seconds` is the phase's wall time. Sampled CPU spans are wall time
 * inside engine systems on the main thread, so they are a lower bound of the renderer process CPU.
 */
export function profileLines(rows: readonly Pick<Sample, "name" | "count" | "sum" | "last">[], intervals: readonly number[], seconds: number): string[] {
    const sorted = intervals.toSorted((a, b) => a - b);
    if (!sorted.length || !(seconds > 0)) throw new Error("Shallot did not report frames.");
    const sampled = (name: string) => rows.find(row => row.name === name && row.count);
    const latest = (name: string) => rows.find(row => row.name === name)?.last;
    const passes = (suffix: string) => rows.filter(row => row.count && row.name.startsWith("render/") && row.name.endsWith(suffix))
        .map(row => ({ name: decodeURIComponent(row.name.slice(7, -suffix.length)), mean: row.sum / row.count, perSecond: row.sum / seconds }))
        .sort((a, b) => b.mean - a.mean);
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const lines = [`Cadence · ${sorted.length} Shallot steps · ${(sorted.length / seconds).toFixed(1)} steps/s · interval mean ${mean.toFixed(2)} ms · ` +
        `p50 ${percentile(sorted, 0.5).toFixed(2)} · p95 ${percentile(sorted, 0.95).toFixed(2)} · max ${sorted.at(-1)!.toFixed(2)} ms`];
    const cpu = passes("/elapsed_cpu");
    if (cpu.length) lines.push(`Engine CPU · ${cpu.reduce((total, row) => total + row.perSecond, 0).toFixed(2)} ms/s in ${cpu.length} timed systems`);
    const gpu = sampled("frame/elapsed_gpu");
    if (gpu) lines.push(`GPU · ${(gpu.sum / gpu.count).toFixed(3)} ms per frame (${gpu.count} samples) · ${latest("render/gpu_unsampled_frames") ?? "?"} missed since startup`);
    for (const [suffix, label] of [["/elapsed_gpu", "GPU passes"], ["/elapsed_cpu", "CPU systems"], ["/indirect", "Indirect commands"]] as const) {
        const top = passes(suffix).slice(0, 10);
        if (top.length) lines.push(`${label} (mean) · ` + top.map(row => `${row.name}=${row.mean.toFixed(suffix === "/indirect" ? 0 : 3)}`).join(" "));
    }
    for (const key of ["bufferBytes", "textureBytes"]) {
        const bytes = latest("memory/" + key);
        if (bytes !== undefined) lines.push(`Shallot ${key} · ${(bytes / 1024 ** 2).toFixed(1)} MiB`);
    }
    const missing: string[] = families.filter(([path]) => path.startsWith("/") ? !passes(path).length : path.startsWith("frame/") ? !gpu : latest(path) === undefined)
        .map(([, label]) => label);
    if (latest("render/timestamp_query") === 0) missing.push("timestamp queries");
    lines.push(`Unavailable · ${missing.join(", ") || "none"}`);
    return lines;
}

type Probe = HTMLCanvasElement & {
    diagnostics?: DiagnosticsStore;
    sessionProfile?: SessionProfile;
    world3dProfile?: SceneProfile;
    finishProfile?: () => {
        samples: Sample[]; intervals: number[]; seconds: number; start?: SessionProfile; end?: SessionProfile;
        sceneStart?: SceneProfile; sceneEnd?: SceneProfile;
    };
};

/** Read Shallot’s bounded rings in-page, before they wrap. GPU results lag by a few frames. */
async function begin(page: Page) {
    await page.evaluate(() => {
        const canvas = document.querySelector<Probe>("#farm-world");
        const store = canvas?.diagnostics;
        if (!canvas || !store) throw new Error("Missing Shallot profiler on the active canvas.");
        const startedAt = performance.now();
        const start = canvas.sessionProfile && { ...canvas.sessionProfile };
        const sceneStart = canvas.world3dProfile && { ...canvas.world3dProfile };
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
            return {
                samples: [...samples.values()], intervals, seconds: (performance.now() - startedAt) / 1000,
                start, end: canvas.sessionProfile, sceneStart, sceneEnd: canvas.world3dProfile,
            };
        };
    });
}

async function report(page: Page) {
    const result = await page.evaluate(() => document.querySelector<Probe>("#farm-world")?.finishProfile?.());
    if (!result) throw new Error("3D view changed during profiling.");
    const { samples, intervals, start, end, sceneStart, sceneEnd, seconds } = result;
    if (start && end) {
        const { updates, pumps, updateRate, pumpRate } = sessionRates(start, end, seconds);
        console.log(`Session · ${updates} updates · ${updateRate.toFixed(2)} ms/s client` +
            (pumps ? ` · ${pumps} pumps · ${pumpRate.toFixed(2)} ms/s local host` : " · no local pump"));
    } else console.log("Session · unavailable");
    console.log(sceneStart && sceneEnd ? sceneLine(sceneStart, sceneEnd) : "Scene sync · unavailable");
    for (const line of profileLines(samples, intervals, seconds)) console.log(line);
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
