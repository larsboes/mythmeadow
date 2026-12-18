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
 *   --at "<District> x,z"  Continue a seeded, fully opened save at this tile instead of a new farm. Writes <prefix>-at.png.
 *   --walk <steps>    After the first capture, hold keys such as "ArrowUp:3000,ArrowLeft+Shift:1500" and report
 *                     frame intervals and hitches with their tiles. Writes <prefix>-walk.png at the end.
 *   --map             Also capture the valley map dialog.
 *   --panels          Also open each HUD overlay (Quest, Tools, Companions, Menu) at 1280×800 and 390×844, then Town & Bonds.
 *   --map-district    Select this district in the map capture without walking there.
 *   --dewfin          Seed a water companion to capture Shellbank.
 *   --roster          Seed two Mosskip and capture the Companions panel.
 *   --breeding        Breed at the cottage path; capture the egg and a hybrid portrait sheet.
 *   --dish-boost      Cook and serve a tart at the first requested district (or Home Farm if none).
 *   --cpu             Sample isolated Chromium process CPU during 3D idle, --walk and each district crossing
 *                     with the 4 s after arrival.
 *   --profile3d       Add Shallot cadence, CPU and GPU timings, indirect commands and session counters to --cpu.
 *                     Lists the counters this browser does not report as unavailable.
 *   --solo            Run the room inside this tab. Incompatible with a server save (--at).
 *   --perf            Print terrain and frame timings from the ?perf=1 marks.
 *   --buffers         Profile CPU ArrayBuffer owners after each arrival. Heap snapshots distort frame timings.
 *   --memory          Print live pixel memory and the JS heap after each arrival, then the largest owners.
 *   --worker-terrain  Opt in to worker terrain and wait for the arrival bake (except with --perf).
 *   --reduced-terrain Capture the active district at reduced detail for comparison with a default shot.
 *   --renderer canvas Draw with Canvas 2D instead of the default WebGL path, to tell renderer bugs from art bugs.
 *   --world 3d        Verify the default in full Chromium with WebGPU. Without this option, capture Storybook.
 *   --quality <tier>  With --world 3d: draw the phone or the desktop tier of `quality.ts`, whatever the device.
 *   --dpr <n>         Device pixel ratio (default 1). Use 2 for HiDPI captures such as README images.
 *   --narrow          Capture an upright touch phone (`narrowPhone`, 390×844) instead of a 1280×800 desktop.
 *   --time <phase>    Wait for day, golden, dusk or starlight before each capture. One phase lasts 60 s of room
 *                     time (`valleyAtmosphere`), so a capture can wait up to 4 minutes. Pair it with --at.
 *
 * Districts are reached on foot, or by fast travel once discovered, in the order given.
 */
import { chromium, type Page } from "@playwright/test";
import { startFarmServer } from "../e2e/farm-server";
import { breedingShotEntries, captureBreeding } from "./breeding-shot";
import { reachDistrict, selectDistrict } from "../e2e/map-route";
import { DISHES } from "../src/domain/dishes";
import { Zone } from "../src/domain/map";
import { dewfinIndex } from "../src/domain/offshore";
import { species } from "../src/domain/species";
import { personalFixture } from "../src/tests/fixtures/personal";
import { districts } from "../src/domain/valley-map";
import { terrainPaintedMark, terrainWorkerReadyMark } from "../src/client/scene-performance";
import { collectShotPerf, printShotPerf } from "./scene-shot-perf";
import { times, timeLabels, type ValleyTime } from "../src/domain/valley-events";
import { browserLaunch } from "../e2e/browser-launch";
import { measurePhase } from "./scene-shot-profile";
import { parseSpot, seedSpot } from "./shot-spot";
import { parseHolds, traceWalk } from "./shot-walk";
import { capturePanels, narrowPhone } from "./shot-panels";
import { startJob } from "./test-job";
import { printBufferOwners } from "./shot-buffers";
import { printMemoryLedger, printMemoryTotal, sampleMemory, traceMemory } from "./shot-memory";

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
const panels = flag("panels");
const mapDistrict = option("map-district");
const perf = flag("perf");
const memory = flag("memory");
const buffers = flag("buffers");
if (buffers && perf) throw new Error("Run --buffers separately from --perf. Heap snapshots pause the game.");
const dewfin = flag("dewfin");
const captureRoster = flag("roster");
const breeding = flag("breeding");
const dishBoost = flag("dish-boost");
const workerTerrain = flag("worker-terrain");
const requireWorkerTerrain = workerTerrain && !perf;
const reducedTerrain = flag("reduced-terrain");
const walkText = option("walk");
const holds = walkText === undefined ? undefined : parseHolds(walkText);
const atText = option("at");
const spot = atText === undefined ? undefined : parseSpot(atText);
const renderer = option("renderer");
const world = option("world");
if (world !== undefined && world !== "3d") throw new Error("--world takes only 3d.");
const world3d = world === "3d";
const profile = flag("profile3d");
const solo = flag("solo");
if (solo && spot) throw new Error("--at seeds a server save. Use --solo with a new farm.");
const cpu = flag("cpu") || profile;
if (cpu && (!world3d || buffers || memory)) throw new Error("Run --cpu or --profile3d with --world 3d and without memory probes.");
const quality = option("quality");
if (quality !== undefined && (!world3d || (quality !== "phone" && quality !== "desktop"))) throw new Error("--quality takes phone or desktop, with --world 3d.");
if (renderer !== undefined && renderer !== "canvas") throw new Error("--renderer takes only canvas; WebGL is the default.");
const dpr = Number(option("dpr") ?? 1);
const narrow = flag("narrow");
const timeText = option("time");
const phase = timeText === undefined ? undefined : times.indexOf(timeText as ValleyTime);
if (phase === -1) throw new Error(`--time needs one of ${times.join(", ")}; got "${timeText}".`);
if (!(dpr > 0)) throw new Error("--dpr needs a positive number.");
if (spot && (dewfin || dishBoost || captureRoster || breeding)) throw new Error("--at seeds its own save; drop the roster and dish options.");
if (reducedTerrain && (workerTerrain || perf)) throw new Error("--reduced-terrain is a visual comparison, not a worker or perf run.");
const stops = args.map((name) => {
    const zone = districts.findIndex((district) => district.name === name);
    if (zone < 0) throw new Error(`Unknown district: ${name}`);
    return zone;
});

/** Wall time of the idle phase and of the dwell after each crossing. */
const PHASE_MS = 4000;

const file = (name: string) => `${out}-${name.replace(/\W+/g, "_")}.png`;

async function serveTart(page: Page) {
    await page.locator("#game-menu > summary").click();
    await page.getByRole("button", { name: "Town & Bonds", exact: true }).click();
    const tart = DISHES[0];
    await page.locator("#hub-kitchen .list-row").filter({ hasText: tart.name })
        .getByRole("button", { name: `Cook (${tart.crops} crop)` }).click();
    await page.getByRole("button", { name: `Serve ${tart.name}` }).click();
    await page.locator("#close-valley-hub").click();
    await page.locator("#game-menu > summary").click();
}

async function capture(page: Page, name: string, zone: number, serve = false) {
    if (phase !== undefined) {
        const label = timeLabels[phase]!;
        await page.locator("#time-weather").filter({ hasText: new RegExp(`^${label} ·`) }).waitFor({ state: "attached", timeout: 300_000 });
    }
    if (requireWorkerTerrain) {
        await page.waitForFunction(({ district, mark }) => performance.getEntriesByName(mark, "mark")
            .some((entry) => (entry as PerformanceMark).detail === district), { district: zone, mark: terrainWorkerReadyMark })
            .catch((error: unknown) => { throw new Error(`No worker terrain ready for ${name}`, { cause: error }); });
    }
    if (world3d && (keys.length || zoom)) {
        // Do not deliver the first input to Storybook while the orbit camera is still loading.
        await page.locator('.farm-render[data-world="3d"] #farm-world').waitFor();
    }
    for (const step of keys) {
        const [key, count = "1"] = step.split("*");
        for (let i = 0; i < Number(count); i++) {
            await page.keyboard.press(key!);
            await page.waitForTimeout(260);
        }
    }
    if (keys.length) console.log(`Confirmed tile after keys: ${await page.locator("#place-name").getAttribute("data-tile")}`);
    if (zoom) {
        await page.mouse.move(640, 420);
        for (let i = 0; i < zoom; i++) {
            await page.mouse.wheel(0, 120);
            await page.waitForTimeout(60);
        }
    }
    await page.waitForTimeout(settle);
    if (world3d) {
        await page.locator(".farm-render[data-world]").waitFor({ state: "attached" });
        const mode = await page.locator(".farm-render").getAttribute("data-world");
        if (mode !== "3d") throw new Error(`The 3D view did not start (data-world="${mode}").`);
        console.log(`Confirmed 3D view: ${name}`);
    } else if (!perf) {
        // Don't capture a different point of the banner's fade while waiting for terrain.
        await page.locator("#region-banner").waitFor({ state: "hidden" });
        const trees = await page.waitForFunction(({ mark, district, reduced }) => {
            const last = performance.getEntriesByName(mark, "mark").at(-1) as PerformanceMark | undefined;
            const detail = last?.detail as { district: number; reduced: boolean; treeLayers: number } | undefined;
            return detail?.district === district && detail.reduced === reduced ? { count: detail.treeLayers } : false;
        }, { mark: terrainPaintedMark, district: zone, reduced: reducedTerrain });
        const treeCount = await trees.jsonValue();
        console.log(`Confirmed painted ${reducedTerrain ? "reduced" : "full"} terrain: ${name} (${treeCount && treeCount.count} sorted tree layers)`);
    }
    if (serve) {
        await serveTart(page);
        const boost = page.locator(".dish-boost-badge").filter({ hasText: /· \d+s$/ });
        await boost.waitFor({ state: "visible" });
        console.log(`Confirmed active HUD boosts: ${await boost.count()} (${await boost.textContent()})`);
    }
    await page.screenshot({ path: file(name) });
    console.log(file(name));
}

// Frame, CPU and perf samples need the host alone. A plain capture shares it and keeps the caller's priority.
startJob(perf || cpu || holds ? "timing" : "background", { nice: false });
const farm = await startFarmServer();
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
    browser = await chromium.launch(world3d ? browserLaunch.world3d : browserLaunch.software);
    const context = await browser.newContext(narrow
        ? { viewport: narrowPhone, deviceScaleFactor: dpr, hasTouch: true, isMobile: true }
        : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr });
    const page = await context.newPage();
    if (perf) await collectShotPerf(page);
    if (memory) await traceMemory(page);
    let peakPixels = 0;
    const recordMemory = async (label: string) => {
        if (memory) peakPixels = Math.max(peakPixels, printMemoryTotal(label, await sampleMemory(page)));
        if (buffers) await printBufferOwners(page, label);
    };
    if (dewfin || dishBoost || captureRoster || breeding) {
        const mosskip = species.findIndex(({ key }) => key === "mosskip");
        const entries = [
            ...(breeding ? breedingShotEntries() : []),
            ...(captureRoster ? [{ species: mosskip, xp: 24, shiny: true }, { species: mosskip, xp: 0, shiny: false }] : []),
            ...(dewfin ? [{ species: dewfinIndex, xp: 0, shiny: false }] : []),
        ];
        const personal = personalFixture({
            crops: dishBoost ? DISHES[0].crops : 0, caughtTotal: entries.length, roster: { entries, activeSlot: 0 },
        });
        await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })), personal);
    }
    page.on("pageerror", (error) => console.error("page error:", error.message));
    // Print the URL of each failed request: the console's "Failed to load resource" text names none.
    // Browser requests such as the favicon raise no page response, so the console line adds its location.
    page.on("response", (response) => {
        if (response.status() >= 400) console.error(`failed response: ${response.status()} ${response.request().method()} ${response.url()}`);
    });
    if (world3d) page.on("console", (message) => { if (message.type() === "warning" || message.type() === "error") console.error(`page ${message.type()}:`, message.text(), message.location().url || ""); });
    const url = new URL(farm.url);
    if (perf) url.searchParams.set("perf", "1");
    else url.searchParams.set("terrainDetail", reducedTerrain ? "reduced" : "inspect");
    if (renderer) url.searchParams.set("renderer", renderer);
    if (!world3d) url.searchParams.set("world", "2d");
    if (profile) url.searchParams.set("profile3d", "1");
    if (solo) url.searchParams.set("solo", "1");
    if (quality) url.searchParams.set("quality", quality);
    if (workerTerrain) url.searchParams.set("terrainWorker", requireWorkerTerrain ? "wait" : "1");
    if (spot) await seedSpot(farm.databasePath, page, spot);
    await page.goto(url.href);
    if (memory) {
        await page.getByRole("button", { name: /^(Enter the Valley|Continue)/ }).first().waitFor();
        await recordMemory("intro");
    }
    if (spot) {
        await page.getByRole("button", { name: /^Continue/ }).click();
        const tile = `${spot.zone}:${spot.x}:${spot.z}`;
        await page.locator("#place-name").and(page.locator(`[data-tile="${tile}"]`)).waitFor();
        console.log(`Confirmed resume: ${districts[spot.zone]!.name} (${spot.x}, ${spot.z})`);
        await capture(page, "at", spot.zone);
    } else {
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        await page.locator("#place-name").filter({ hasText: "Home Farm" }).waitFor();
        await capture(page, "farm", Zone.Farm, dishBoost && !stops.length);
    }
    await recordMemory(spot ? districts[spot.zone]!.name : "farm");
    const phaseRun = (label: string, run: () => Promise<void>) =>
        cpu ? measurePhase(browser!, page, profile, label, run) : run();
    if (cpu) await phaseRun("Idle", () => page.waitForTimeout(PHASE_MS));
    if (holds) {
        await phaseRun("Walk", () => traceWalk(page, holds));
        await page.screenshot({ path: file("walk") });
        console.log(file("walk"));
    }
    if (breeding) {
        await captureBreeding(page, file);
        await page.locator("#companion-panel > summary").click();
    }
    for (const [index, zone] of stops.entries()) {
        const { name, arrival: [x, z] } = districts[zone]!;
        // Fast travel lands at once. The phase also covers the districts that load and dress after arrival.
        await phaseRun(`Crossing to ${name}`, async () => {
            await reachDistrict(page, zone);
            if (cpu) await page.waitForTimeout(PHASE_MS);
        });
        console.log(`Confirmed arrival: ${name} (${x}, ${z})`);
        await capture(page, name, zone, dishBoost && index === 0);
        await recordMemory(name);
    }
    if (memory) {
        console.log(`Memory peak: ${(peakPixels / 1024 ** 2).toFixed(1)} MiB pixels. Largest owners at the end:`);
        printMemoryLedger(await sampleMemory(page), 40);
    }
    if (captureRoster) {
        const panel = page.locator("#companion-panel");
        await panel.locator("summary").click();
        const mosskipRows = panel.locator(".training-party .list-row").filter({ hasText: "Mosskip" });
        await mosskipRows.nth(1).waitFor();
        const count = await mosskipRows.count();
        if (count !== 2) throw new Error(`Expected two Mosskip roster entries; found ${count}`);
        console.log(`Confirmed Mosskip roster entries: ${count}`, await mosskipRows.allTextContents());
        await page.screenshot({ path: file("roster") });
        console.log(file("roster"));
    }
    if (panels) await capturePanels(page, file);
    if (captureMap || mapDistrict) {
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        const map = mapDistrict ? await selectDistrict(page, mapDistrict) : page.getByRole("dialog", { name: "Valley map" });
        await map.locator(".valley-map-board").waitFor();
        await map.screenshot({ path: file("map") });
        console.log(file("map"));
    }
    if (perf) await printShotPerf(page);
} finally {
    try { await browser?.close(); }
    finally { await farm.close(); }
}
