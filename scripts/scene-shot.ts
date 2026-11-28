/**
 * Screenshot the game in headless Chromium against a disposable room server.
 *
 *   bun scripts/scene-shot.ts [options] [district names...]
 *
 * Options:
 *   --out <prefix>    File prefix (default: test-results/shot). Writes <prefix>-farm.png and one PNG per district.
 *   --keys <steps>    Key presses after each arrival, such as "ArrowUp*9,ArrowRight*2".
 *   --zoom <n>        Mouse-wheel notches to zoom out (default 0).
 *   --settle <ms>     Wait before each screenshot (default 2500).
 *   --map             Also capture the valley map dialog.
 *   --map-district    Select this district in the map capture without walking there.
 *   --dewfin          Seed a water companion to capture Shellbank.
 *   --dish-boost      Cook and serve a tart at the first requested district (or Home Farm if none).
 *   --perf            Print terrain and frame timings from the ?perf=1 marks.
 *   --worker-terrain  Opt in to worker terrain and wait for the arrival bake (except with --perf).
 *
 * Districts are reached on foot, or by fast travel once discovered, in the order given.
 */
import { chromium, type Page } from "@playwright/test";
import { startFarmServer } from "../e2e/farm-server";
import { reachDistrict, selectDistrict } from "../e2e/map-route";
import { DISHES, TART } from "../src/domain/dishes";
import { Zone } from "../src/domain/map";
import { dewfinIndex } from "../src/domain/offshore";
import { personalBaseLength } from "../src/domain/personal-save";
import { districts } from "../src/domain/valley-map";
import { terrainWorkerReadyMark } from "../src/client/scene-performance";

const args = process.argv.slice(2);
const option = (name: string) => {
    const index = args.indexOf(`--${name}`);
    return index < 0 ? undefined : args.splice(index, 2)[1];
};
const flag = (name: string) => {
    const index = args.indexOf(`--${name}`);
    if (index >= 0) args.splice(index, 1);
    return index >= 0;
};
const out = option("out") ?? "test-results/shot";
const keys = (option("keys") ?? "").split(",").filter(Boolean);
const zoom = Number(option("zoom") ?? 0);
const settle = Number(option("settle") ?? 2500);
const captureMap = flag("map");
const mapDistrict = option("map-district");
const perf = flag("perf");
const dewfin = flag("dewfin");
const dishBoost = flag("dish-boost");
const workerTerrain = flag("worker-terrain");
const requireWorkerTerrain = workerTerrain && !perf;
const stops = args.map((name) => {
    const zone = districts.findIndex((district) => district.name === name);
    if (zone < 0) throw new Error(`Unknown district: ${name}`);
    return zone;
});

const file = (name: string) => `${out}-${name.replace(/\W+/g, "_")}.png`;

async function serveTart(page: Page) {
    await page.locator("#game-menu > summary").click();
    await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
    const tart = DISHES[TART];
    await page.locator("#hub-kitchen .list-row").filter({ hasText: tart.name })
        .getByRole("button", { name: `Cook (${tart.crops} crop)` }).click();
    await page.getByRole("button", { name: `Serve ${tart.name}` }).click();
    await page.locator("#close-valley-hub").click();
    await page.locator("#game-menu > summary").click();
}

async function capture(page: Page, name: string, zone: number, serve = false) {
    if (requireWorkerTerrain) {
        await page.waitForFunction(({ district, mark }) => performance.getEntriesByName(mark, "mark")
            .some((entry) => (entry as PerformanceMark).detail === district), { district: zone, mark: terrainWorkerReadyMark })
            .catch((error: unknown) => { throw new Error(`No worker terrain ready for ${name}`, { cause: error }); });
    }
    for (const step of keys) {
        const [key, count = "1"] = step.split("*");
        for (let i = 0; i < Number(count); i++) {
            await page.keyboard.press(key!);
            await page.waitForTimeout(260);
        }
    }
    if (zoom) {
        await page.mouse.move(640, 420);
        for (let i = 0; i < zoom; i++) {
            await page.mouse.wheel(0, 120);
            await page.waitForTimeout(60);
        }
    }
    await page.waitForTimeout(settle);
    // Don't capture a different point of the banner's fade while waiting for terrain.
    if (!perf) await page.locator("#region-banner").waitFor({ state: "hidden" });
    if (serve) {
        await serveTart(page);
        const boost = page.locator(".dish-boost-badge").filter({ hasText: /· \d+s$/ });
        await boost.waitFor({ state: "visible" });
        console.log(`Confirmed active HUD boosts: ${await boost.count()} (${await boost.textContent()})`);
    }
    await page.screenshot({ path: file(name) });
    console.log(file(name));
}

const farm = await startFarmServer();
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    if (dewfin || dishBoost) {
        const personal = Array<number>(personalBaseLength).fill(0);
        if (dewfin) {
            personal[12] = 1 << dewfinIndex;
            personal[13] = dewfinIndex;
        }
        if (dishBoost) personal[0] = DISHES[TART].crops;
        await page.addInitScript((personal) => localStorage.setItem("fablefurrow:profile", JSON.stringify({ personal })), personal);
    }
    page.on("pageerror", (error) => console.error("page error:", error.message));
    const url = new URL(farm.url);
    if (perf) url.searchParams.set("perf", "1");
    if (workerTerrain) url.searchParams.set("terrainWorker", requireWorkerTerrain ? "wait" : "1");
    await page.goto(url.href);
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await page.locator("#place-name").filter({ hasText: "Home Farm" }).waitFor();
    await capture(page, "farm", Zone.Farm, dishBoost && !stops.length);
    for (const [index, zone] of stops.entries()) {
        await reachDistrict(page, zone);
        const { name, arrival: [x, z] } = districts[zone]!;
        console.log(`Confirmed arrival: ${name} (${x}, ${z})`);
        await capture(page, name, zone, dishBoost && index === 0);
    }
    if (captureMap || mapDistrict) {
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        const map = mapDistrict ? await selectDistrict(page, mapDistrict) : page.getByRole("dialog", { name: "Valley map" });
        await map.locator(".valley-map-board").waitFor();
        await map.screenshot({ path: file("map") });
        console.log(file("map"));
    }
    if (perf) {
        const { marks, raster, workerUsed } = await page.evaluate((workerMark) => {
            const workerUsed = new Set(performance.getEntriesByName(workerMark, "mark")
                .map((entry) => (entry as PerformanceMark).detail)).size;
            const measures = performance.getEntriesByType("measure") as PerformanceMeasure[];
            type Residency = { districts: number; rgbaBytes: number; bitmapBytes?: number; pendingBytes?: number };
            const cache = measures.filter(({ name }) => name === "fablefurrow:terrain-residency")
                .map(({ detail }) => detail as Residency);
            const marks = measures
                .filter(({ name }) => /terrain-(demand|slice|worker)|scene-frame|district-paint|hud-update|save-progress/.test(name))
                .map(({ name, duration, detail }) => ({ name, ms: duration, detail: JSON.stringify(detail ?? "") }));
            return { marks, workerUsed, raster: cache.length ? {
                completed: Math.max(...cache.map(({ rgbaBytes }) => rgbaBytes)),
                bitmap: Math.max(...cache.map(({ bitmapBytes }) => bitmapBytes ?? 0)),
                pending: Math.max(...cache.map(({ pendingBytes }) => pendingBytes ?? 0)),
                total: Math.max(...cache.map(({ rgbaBytes, bitmapBytes = 0, pendingBytes = 0 }) =>
                    rgbaBytes + bitmapBytes + pendingBytes)),
            } : undefined };
        }, terrainWorkerReadyMark);
        console.log(`Worker-backed districts: ${workerUsed}`);
        if (raster) {
            const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(1);
            console.log(`Terrain peak nominal RGBA: ${mib(raster.completed)} MiB completed · ${mib(raster.bitmap)} MiB transferred · ${mib(raster.pending)} MiB pending · ${mib(raster.total)} MiB combined`);
        }
        const groups = new Map<string, number[]>();
        for (const { name, ms, detail } of marks) {
            const key = `${name} ${detail}`;
            groups.set(key, [...groups.get(key) ?? [], ms]);
        }
        for (const [key, values] of [...groups].sort()) {
            const p95 = values.sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1]!;
            console.log(`${key}  n=${values.length}  p95=${p95.toFixed(2)}ms  max=${Math.max(...values).toFixed(0)}ms  sum=${values.reduce((a, b) => a + b, 0).toFixed(0)}ms`);
        }
    }
} finally {
    try { await browser?.close(); }
    finally { await farm.close(); }
}
