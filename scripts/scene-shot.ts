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
 *   --dressing        Open the dressing room from Menu after the last stop. Writes <prefix>-dressing_looks.png
 *                     and <prefix>-dressing_clothing.png. Pair it with --narrow for the phone layout.
 *   --dewfin          Seed a water companion to capture Shellbank.
 *   --roster          Seed two Mosskip and capture the roster and field cards.
 *   --breeding        Breed at the cottage path; capture the egg and a hybrid portrait sheet.
 *   --school            Seed the book and capture Quest with Reed Ring pinned. Requires --at.
 *   --supper            Seed a saved bowl and an invitation by the farm path with --at.
 *   --bell <beds|gate>   Hang the answering bell in the --at save.
 *   --showcase        Place and mark a Warm Lantern on Home Farm, then step west. Works with --at.
 *   --dish-boost      Cook and serve a tart at the first requested district (or Home Farm if none).
 *   --cpu             Sample isolated Chromium process CPU during 3D idle, --walk and each district crossing
 *                     with the 4 s after arrival.
 *   --profile3d       Add Shallot cadence, CPU and GPU timings, indirect commands and session counters to --cpu.
 *                     Lists the counters this browser does not report as unavailable.
 *   --solo            Run the room inside this tab. Incompatible with a server save (--at).
 *   --buffers         Profile CPU ArrayBuffer owners after each arrival. Heap snapshots distort frame timings.
 *   --quality <tier>  Draw the phone or the desktop tier of `quality.ts`, whatever the device.
 *   --dpr <n>         Device pixel ratio (default 1). Use 2 for HiDPI captures such as README images.
 *   --base <url>      Use a running `bun run dev` server instead of a disposable production server. Requires
 *                     --solo, so no save touches its room server. Dev-only switches such as `parts=1` need it.
 *   --param <k=v>     Add a page query parameter, such as character=mira or parts=1. Repeat it for several.
 *   --narrow          Capture an upright touch phone (`narrowPhone`, 390×844) instead of a 1280×800 desktop.
 *   --rain            Wait for rain on the room clock instead of --time. Check motion and capture a still view too.
 *   --time <phase>    Wait for day, golden, dusk or starlight before each capture. One phase lasts 60 s of room
 *                     time (`valleyAtmosphere`), so a capture can wait up to 4 minutes. Pair it with --at.
 *
 * Districts are reached on foot, or by fast travel once discovered, in the order given. The shot runs
 * full Chromium with WebGPU (`browserLaunch.world3d`) and fails if the 3D world does not start.
 */
import { chromium, expect, type Page } from "@playwright/test";
import { startFarmServer } from "../e2e/farm-server";
import { lanternMarker, showLantern } from "../e2e/showcase";
import { breedingShotEntries, captureBreeding } from "./breeding-shot";
import { reachDistrict, selectDistrict } from "../e2e/map-route";
import { bellSites } from "../src/domain/bell";
import { DISHES } from "../src/domain/dishes";
import { Zone } from "../src/domain/map";
import { dewfinIndex } from "../src/domain/offshore";
import { species } from "../src/domain/species";
import { personalFixture } from "../src/tests/fixtures/personal";
import { districts } from "../src/domain/valley-map";
import { showers } from "../src/client/world3d/weather";
import { times, timeLabels, type ValleyTime } from "../src/domain/valley-events";
import { browserLaunch } from "../e2e/browser-launch";
import { measurePhase } from "./scene-shot-profile";
import { parseSpot, seedSpot } from "./shot-spot";
import { parseHolds, traceWalk } from "./shot-walk";
import { capturePanels, narrowPhone } from "./shot-panels";
import { captureDressing } from "./shot-dressing";
import { startJob } from "./test-job";
import { printBufferOwners } from "./shot-buffers";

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
const dressing = flag("dressing");
const buffers = flag("buffers");
const dewfin = flag("dewfin");
const captureRoster = flag("roster");
const breeding = flag("breeding");
const showcase = flag("showcase");
const dishBoost = flag("dish-boost");
const walkText = option("walk");
const holds = walkText === undefined ? undefined : parseHolds(walkText);
const atText = option("at");
const spot = atText === undefined ? undefined : parseSpot(atText);
const school = flag("school");
if (school && !spot) throw new Error("--school needs an --at tile.");
const supper = flag("supper");
if (supper && !spot) throw new Error("--supper needs an --at tile.");
const bellKey = option("bell");
const bell = bellSites.find(site => site.key === bellKey);
if (bellKey !== undefined && (!bell || !spot)) throw new Error("--bell needs beds or gate and an --at tile.");
const profile = flag("profile3d");
const solo = flag("solo");
if (solo && spot) throw new Error("--at seeds a server save. Use --solo with a new farm.");
const base = option("base");
if (base && !solo) throw new Error("--base needs --solo: a shot must not write saves to a dev server.");
const params: [string, string][] = [];
for (let param = option("param"); param !== undefined; param = option("param")) {
    const [key, value = ""] = param.split("=", 2);
    if (!key) throw new Error("--param takes key=value.");
    params.push([key, value]);
}
const cpu = flag("cpu") || profile;
if (cpu && buffers) throw new Error("Run --cpu or --profile3d without --buffers. Heap snapshots pause the game.");
const quality = option("quality");
if (quality !== undefined && quality !== "phone" && quality !== "desktop") throw new Error("--quality takes phone or desktop.");
const dpr = Number(option("dpr") ?? 1);
const narrow = flag("narrow");
const rain = flag("rain");
const timeText = option("time");
if (rain && timeText !== undefined) throw new Error("Choose --rain or --time.");
const phase = timeText === undefined ? undefined : times.indexOf(timeText as ValleyTime);
if (phase === -1) throw new Error(`--time needs one of ${times.join(", ")}; got "${timeText}".`);
if (!(dpr > 0)) throw new Error("--dpr needs a positive number.");
if (spot && showcase && spot.zone !== Zone.Farm) throw new Error("--showcase needs a Home Farm tile.");
if (spot && (dewfin || dishBoost || captureRoster || breeding)) throw new Error("--at seeds its own save; drop the roster and dish options.");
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
    if (rain) {
        await expect(page.locator("#time-weather")).toHaveText(/ · Rain$/, { timeout: 420_000 });
    }
    if (phase !== undefined) {
        const label = timeLabels[phase]!;
        await page.locator("#time-weather").filter({ hasText: new RegExp(`^${label} ·`) }).waitFor({ state: "attached", timeout: 300_000 });
    }
    // Do not deliver the first input while the orbit camera is still loading.
    await page.locator('.farm-render[data-world="3d"] #farm-world').waitFor();
    for (const step of keys) {
        const [key, count = "1"] = step.split("*");
        for (let i = 0; i < Number(count); i++) {
            await page.keyboard.press(key!);
            await page.waitForTimeout(260);
        }
    }
    if (keys.length) console.log(`Confirmed tile after keys: ${await page.locator("#place-name").getAttribute("data-tile")}`);
    if (zoom) {
        await page.locator("#farm-world").hover();
        for (let i = 0; i < zoom; i++) {
            await page.mouse.wheel(0, 120);
            await page.waitForTimeout(60);
        }
    }
    await page.waitForTimeout(settle);
    const mode = await page.locator(".farm-render").getAttribute("data-world");
    if (mode !== "3d") throw new Error(`The 3D view did not start (data-world="${mode}").`);
    console.log(`Confirmed 3D view: ${name}`);
    if (serve) {
        await serveTart(page);
        const boost = page.locator(".dish-boost-badge").filter({ hasText: /· \d+s$/ });
        await boost.waitFor({ state: "visible" });
        console.log(`Confirmed active HUD boosts: ${await boost.count()} (${await boost.textContent()})`);
    }
    if (showcase && (name === "farm" || name === "at")) {
        await expect(lanternMarker(page)).toBeInViewport();
        console.log(`Confirmed showcase markers: ${await lanternMarker(page).count()}`);
    }
    await page.screenshot({ path: file(name) });
    console.log(file(name));
    if (rain) {
        const drops = page.locator(".world-rain span");
        await expect(drops).toHaveCount(showers.rain.count);
        const first = drops.first();
        await expect(first).toHaveCSS("animation-name", "rain-fall");
        const transform = () => first.evaluate(node => getComputedStyle(node).transform);
        const initial = await transform();
        await expect.poll(transform).not.toBe(initial);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(first).toHaveCSS("animation-name", "none");
        await expect(first).toBeVisible();
        const still = file(`${name}-still`);
        await page.screenshot({ path: still });
        console.log(`Confirmed ${await drops.count()} moving rain streaks, still under reduced motion: ${still}`);
        await page.emulateMedia({ reducedMotion: null });
    }
}

// Frame and CPU samples need the host alone. A plain capture shares it and keeps the caller's priority.
startJob(cpu || holds ? "timing" : "background", { nice: false });
const farm = base ? { url: base, databasePath: "", close: async () => {} } : await startFarmServer();
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
    browser = await chromium.launch(browserLaunch.world3d);
    const context = await browser.newContext(narrow
        ? { viewport: narrowPhone, deviceScaleFactor: dpr, hasTouch: true, isMobile: true }
        : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr });
    const page = await context.newPage();
    const recordBuffers = async (label: string) => {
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
    page.on("console", (message) => { if (message.type() === "warning" || message.type() === "error") console.error(`page ${message.type()}:`, message.text(), message.location().url || ""); });
    const url = new URL(farm.url);
    if (profile) url.searchParams.set("profile3d", "1");
    if (solo) url.searchParams.set("solo", "1");
    if (quality) url.searchParams.set("quality", quality);
    for (const [key, value] of params) url.searchParams.set(key, value);
    if (spot) await seedSpot(farm.databasePath, page, spot, bell?.id, supper, school);
    await page.goto(url.href);
    if (spot) {
        await page.getByRole("button", { name: /^Continue/ }).click();
        const tile = `${spot.zone}:${spot.x}:${spot.z}`;
        await page.locator("#place-name").and(page.locator(`[data-tile="${tile}"]`)).waitFor();
        console.log(`Confirmed resume: ${districts[spot.zone]!.name} (${spot.x}, ${spot.z})`);
        if (showcase) await showLantern(page, [spot.x, spot.z]);
        await capture(page, "at", spot.zone);
        if (school) {
            if (spot.zone === Zone.Farm) await expect(page.locator(".world-label").filter({ hasText: "Lesson book" })).toBeInViewport();
            await page.locator("#chapter > summary").click();
            const book = page.locator("#school-quest");
            await expect(book).toContainText("Pinned: Reed Ring");
            await book.evaluate(node => node.scrollIntoView({ block: "start" }));
            await page.waitForTimeout(settle);
            await expect(book.locator("li").first()).toBeInViewport();
            await page.screenshot({ path: file("school") });
            console.log("Confirmed lesson pages:", await book.locator("li").count(), file("school"));
            await page.locator("#chapter > summary").click();
        }
    } else {
        // A `character` link opens the picker directly; otherwise enter from the title page.
        const enter = page.getByRole("button", { name: /^Enter the Valley/ });
        const create = page.getByRole("button", { name: "Create farm", exact: true });
        await enter.or(create).first().waitFor();
        if (await enter.isVisible()) await enter.click();
        await create.click();
        await page.locator("#place-name").filter({ hasText: "Home Farm" }).waitFor();
        if (showcase) await showLantern(page);
        await capture(page, "farm", Zone.Farm, dishBoost && !stops.length);
    }
    await recordBuffers(spot ? districts[spot.zone]!.name : "farm");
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
        await recordBuffers(name);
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
        await panel.getByRole("button", { name: "Field cards" }).click();
        const cards = panel.locator(".specimen-cards li").filter({ hasText: "Mosskip" });
        await expect(cards).toHaveCount(1);
        await cards.scrollIntoViewIfNeeded();
        await page.screenshot({ path: file("cards"), fullPage: narrow });
        console.log(file("cards"), await cards.allTextContents());
    }
    if (panels) await capturePanels(page, file);
    if (dressing) await captureDressing(page, file, settle);
    if (captureMap || mapDistrict) {
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        const map = mapDistrict ? await selectDistrict(page, mapDistrict) : page.getByRole("dialog", { name: "Valley map" });
        await map.locator(".valley-map-board").waitFor();
        await map.screenshot({ path: file("map") });
        console.log(file("map"));
    }
} finally {
    try { await browser?.close(); }
    finally { await farm.close(); }
}
