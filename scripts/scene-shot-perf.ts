import type { Page } from "@playwright/test";
import { districts } from "../src/domain/valley-map";
import { terrainWorkerReadyMark } from "../src/client/scene-performance";

type Residency = {
    rgbaBytes: number;
    reducedBytes?: number;
    reducedFrames?: number;
    reducedDistricts?: number;
    maxReducedRun?: number;
    maxActiveReducedRun?: number;
    visibleDowngrades?: number;
    missingActiveFrames?: number;
    bitmapBytes?: number;
    pendingBytes?: number;
    cutBytes?: number;
};

type GpuResidency = { event: "upload" | "band"; districts: number; fullDistricts: number; banded: number; bytes: number };
type AtlasFrame = { usedSprites: number; layers: number; cells: number; capacity: number; transient: number; batches: number; uploads: number; evictions: number };

type BakeTarget ={ district: number; tier: "reduced" | "full"; urgent: boolean };
type Sample = { name: string; ms: number; detail?: {
    district?: number; reduced?: boolean; retro?: boolean; clippedTerrainTexels?: number; first?: BakeTarget; last?: BakeTarget;
} & Partial<Residency> };
type Profile = { samples: Sample[]; observer: PerformanceObserver };
type ProfileWindow = Window & { terrainProfile?: Profile };

/** Collect a finite tour without losing early frames when the game's trace buffer wraps. */
export async function collectShotPerf(page: Page) {
    await page.addInitScript(() => {
        const samples: Sample[] = [];
        const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as PerformanceMeasure[]) {
                if (/^mythmeadow:(terrain-|atlas-|scene-frame|district-paint|hud-update|save-progress)/.test(entry.name)) {
                    samples.push({ name: entry.name.slice("mythmeadow:".length), ms: entry.duration, detail: entry.detail });
                }
            }
        });
        observer.observe({ type: "measure", buffered: true });
        (window as ProfileWindow).terrainProfile = { samples, observer };
    });
}

const sliceCeilingMs = 4;
const describeTarget = ({ district, tier, urgent }: BakeTarget) =>
    `${districts[district]!.name} (${tier}, ${urgent ? "visible priority" : "background"})`;

/** Report all samples from the same route, with frame times split by raster tier. */
export async function printShotPerf(page: Page) {
    const { samples, workerUsed } = await page.evaluate((workerMark) => {
        const { samples, observer } = (window as ProfileWindow).terrainProfile!;
        const workerUsed = new Set(performance.getEntriesByName(workerMark, "mark")
            .map((entry) => (entry as PerformanceMark).detail)).size;
        observer.disconnect();
        return { samples, workerUsed };
    }, terrainWorkerReadyMark);
    console.log(`Worker-backed districts: ${workerUsed}`);
    const cache = samples.filter(({ name }) => name === "terrain-residency").map(({ detail }) => detail as Residency);
    if (cache.length) {
        const peak = (bytes: (sample: Residency) => number) => Math.max(...cache.map(bytes));
        const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(1);
        console.log(`Terrain peak nominal RGBA: ${mib(peak((s) => s.rgbaBytes))} MiB full · ` +
            `${mib(peak((s) => s.reducedBytes ?? 0))} MiB reduced · ${mib(peak((s) => s.bitmapBytes ?? 0))} MiB transferred · ` +
            `${mib(peak((s) => s.pendingBytes ?? 0))} MiB pending · ${mib(peak((s) => s.cutBytes ?? 0))} MiB cliff cuts · ` +
            `${mib(peak((s) => s.rgbaBytes + (s.reducedBytes ?? 0) + (s.bitmapBytes ?? 0) +
                (s.pendingBytes ?? 0) + (s.cutBytes ?? 0)))} MiB combined`);
        console.log(`Frames drawn from reduced terrain: ${peak((s) => s.reducedFrames ?? 0)}`);
        console.log(`Reduced districts baked: ${peak((s) => s.reducedDistricts ?? 0)} · ` +
            `longest reduced run: ${peak((s) => s.maxReducedRun ?? 0)} frames per district, ` +
            `${peak((s) => s.maxActiveReducedRun ?? 0)} frames in the live active district · ` +
            `consecutive-frame downgrades: ${peak((s) => s.visibleDowngrades ?? 0)} · ` +
            `active district missing: ${peak((s) => s.missingActiveFrames ?? 0)} frames`);
    }
    // Each sample is one district texture upload; its duration is the upload time.
    const textures = samples.filter(({ name }) => name === "terrain-gpu-residency").map(({ detail }) => detail as GpuResidency);
    if (textures.length) {
        const peak = Math.max(...textures.map(({ bytes }) => bytes));
        const uploads = textures.filter(({ event }) => event === "upload").length;
        console.log(`GPU terrain textures: ${uploads} uploads · ${textures.length - uploads} cropped to bands · ` +
            `peak ${(peak / 1024 ** 2).toFixed(1)} MiB · peak ${Math.max(...textures.map(({ fullDistricts }) => fullDistricts))} full districts resident`);
    }
    const atlas = samples.filter(({ name }) => name === "atlas-frame").map(({ detail }) => detail as AtlasFrame);
    if (atlas.length) {
        const peak = (value: (frame: AtlasFrame) => number) => Math.max(...atlas.map(value));
        const sum = (value: (frame: AtlasFrame) => number) => atlas.reduce((total, frame) => total + value(frame), 0);
        console.log(`Sprite atlas: peak ${peak((f) => f.usedSprites)} retained sprites in one frame · ` +
            `peak ${peak((f) => f.cells)} sprites in ${peak((f) => f.layers)}/${atlas[0]!.capacity} layers · peak ${peak((f) => f.transient)} transient · peak ${peak((f) => f.batches)} batches · ` +
            `${sum((f) => f.uploads)} uploads · ${sum((f) => f.evictions)} evictions · ` +
            `${atlas.filter((f) => f.uploads).length} frames with uploads`);
    }
    let clippedTexels = 0;
    let clippingFrames = 0;
    const groups = new Map<string, number[]>([["terrain-slice", []], ["scene-frame", []],
        ["scene-frame with reduced", []], ["scene-frame without reduced", []]]);
    for (const { name, ms, detail } of samples) {
        if (name === "terrain-residency" || name === "atlas-frame") continue;
        const keys = [name];
        if (name === "scene-frame") {
            if (detail?.district !== undefined) keys.push(`${name} district=${detail.district}`);
            if (detail?.clippedTerrainTexels) {
                clippedTexels += detail.clippedTerrainTexels;
                clippingFrames++;
            }
        }
        if (name === "scene-frame" && !detail?.retro && detail?.reduced !== undefined) {
            keys.push(detail.reduced ? "scene-frame with reduced" : "scene-frame without reduced");
        }
        if (name === "terrain-slice" && ms > sliceCeilingMs && detail?.first) {
            const first = describeTarget(detail.first), last = detail.last && describeTarget(detail.last);
            const steps = !last ? `before advancing ${first}` : first === last ? last : `${first} → ${last}`;
            console.log(`Terrain slice > ${sliceCeilingMs}ms: ${ms.toFixed(2)}ms · ${steps}`);
        }
        for (const key of keys) {
            const values = groups.get(key) ?? [];
            values.push(ms);
            groups.set(key, values);
        }
    }
    console.log(`Transparent terrain source texels outside submitted crops: ${clippedTexels} in ${clippingFrames} frames`);
    for (const [key, values] of [...groups].sort()) {
        values.sort((a, b) => a - b);
        const p95 = values[Math.ceil(values.length * .95) - 1];
        const max = values.at(-1);
        console.log(`${key}  n=${values.length}` + (p95 === undefined ? "" :
            `  p95=${p95.toFixed(2)}ms  max=${max!.toFixed(2)}ms  sum=${values.reduce((a, b) => a + b, 0).toFixed(0)}ms`));
    }
}
