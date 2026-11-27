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
 *   --main-terrain    Disable the terrain worker to verify the synchronous fallback.
 *   --perf            Print terrain and frame timings from the ?perf=1 marks.
 *
 * Districts are reached on foot, or by fast travel once discovered, in the order given.
 */
import { chromium, type Page } from "@playwright/test";
import { startFarmServer } from "../e2e/farm-server";
import { reachDistrict, selectDistrict } from "../e2e/map-route";
import { dewfinIndex } from "../src/domain/offshore";
import { personalBaseLength } from "../src/domain/personal-save";
import { districts } from "../src/domain/valley-map";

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
const mainTerrain = flag("main-terrain");
const stops = args.map((name) => {
    const zone = districts.findIndex((district) => district.name === name);
    if (zone < 0) throw new Error(`Unknown district: ${name}`);
    return zone;
});

const file = (name: string) => `${out}-${name.replace(/\W+/g, "_")}.png`;

async function capture(page: Page, name: string) {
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
    await page.screenshot({ path: file(name) });
    console.log(file(name));
}

const farm = await startFarmServer();
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    if (dewfin) {
        const personal = Array<number>(personalBaseLength).fill(0);
        personal[12] = 1 << dewfinIndex;
        personal[13] = dewfinIndex;
        await page.addInitScript((personal) => localStorage.setItem("fablefurrow:profile", JSON.stringify({ personal })), personal);
    }
    page.on("pageerror", (error) => console.error("page error:", error.message));
    const url = new URL(farm.url);
    if (perf) url.searchParams.set("perf", "1");
    if (mainTerrain) url.searchParams.set("terrainWorker", "0");
    await page.goto(url.href);
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await page.locator("#place-name").filter({ hasText: "Home Farm" }).waitFor();
    await capture(page, "farm");
    for (const zone of stops) {
        await reachDistrict(page, zone);
        const { name, arrival: [x, z] } = districts[zone]!;
        console.log(`Confirmed arrival: ${name} (${x}, ${z})`);
        await capture(page, name);
    }
    if (captureMap || mapDistrict) {
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        const map = mapDistrict ? await selectDistrict(page, mapDistrict) : page.getByRole("dialog", { name: "Valley map" });
        await map.locator(".valley-map-board").waitFor();
        await map.screenshot({ path: file("map") });
        console.log(file("map"));
    }
    if (perf) {
        const { marks, residency } = await page.evaluate(() => {
            const measures = performance.getEntriesByType("measure") as PerformanceMeasure[];
            const cache = measures.filter(({ name }) => name === "fablefurrow:terrain-residency").at(-1);
            const marks = measures
                .filter(({ name }) => /terrain-(demand|slice)|scene-frame|district-paint/.test(name))
                .map(({ name, duration, detail }) => ({ name, ms: duration, detail: JSON.stringify(detail ?? "") }));
            return { marks, residency: cache?.detail as { districts: number; rgbaBytes: number } | undefined };
        });
        if (residency) {
            const { districts, rgbaBytes } = residency;
            console.log(`Terrain cache: ${districts} districts · ${(rgbaBytes / (1024 * 1024)).toFixed(1)} MiB nominal RGBA`);
        }
        const groups = new Map<string, number[]>();
        for (const { name, ms, detail } of marks) {
            const key = `${name} ${detail}`;
            groups.set(key, [...groups.get(key) ?? [], ms]);
        }
        for (const [key, values] of [...groups].sort()) {
            console.log(`${key}  n=${values.length}  max=${Math.max(...values).toFixed(0)}ms  sum=${values.reduce((a, b) => a + b, 0).toFixed(0)}ms`);
        }
    }
} finally {
    try { await browser?.close(); }
    finally { await farm.close(); }
}
