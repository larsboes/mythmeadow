import { parseArgs } from "node:util";
import { chromium, firefox, webkit, type Page } from "@playwright/test";
import { browserLaunch } from "../e2e/browser-launch";
import { startFarmServer } from "../e2e/farm-server";
import { startJob } from "./test-job";
import { traceReturns, type ReturnWalk } from "./benchmark-returns";
import { firstPlayDisplay } from "../e2e/first-play-display";

const entryModes = ["enter", "skip", "watch"] as const;
type EntryMode = (typeof entryModes)[number];
type EntryClick = "skip" | "enter" | "create";
type Probe = {
    clicks: { button: EntryClick; atMs: number; filmPlaying: boolean }[];
    tiles: { tile: string; atMs: number }[];
    frames: number[];
    pickerFocusedAt?: number;
    heldAt?: number;
    releasedAt?: number;
};
type ProbeWindow = typeof window & { firstPlayProbe?: Probe };

/** Time one entry and continuous walk using a fresh page in a disposable browser context. */
export async function measureFirstPlay(page: Page, url: string, mode: EntryMode) {
    // Pin the route so terrain or spawn changes cannot silently change the workload.
    const spawn = "0:3:4";
    const seam = "1:6:0";
    const place = "#place-name";
    const clickTargets = { ".intro-cinema-skip": "skip", "#enter-valley": "enter", "#create": "create" } as const;
    const target = new URL(url);
    const solo = target.searchParams.get("solo") === "1";
    const roomMode = solo ? "solo" : "online";
    const pageErrors: string[] = [];
    let roomReservations = 0;
    let roomSockets = 0;
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("request", (request) => {
        if (request.method() === "POST" && new URL(request.url()).pathname === "/rooms") roomReservations++;
    });
    page.on("websocket", (socket) => {
        if (new URL(socket.url()).pathname === "/game") roomSockets++;
    });
    page.setDefaultTimeout(8_000);
    page.setDefaultNavigationTimeout(15_000);
    await page.addInitScript(({ place, clickTargets }) => {
        performance.setResourceTimingBufferSize(1_000);
        const probe: Probe = { clicks: [], tiles: [], frames: [] };
        (window as ProbeWindow).firstPlayProbe = probe;
        const selectors = Object.entries(clickTargets);
        let tileObserver: MutationObserver | undefined;
        window.addEventListener("click", (event) => {
            if (!event.isTrusted) return;
            const button = event.target instanceof Element && event.target.closest("button");
            if (!button) return;
            const match = selectors.find(([selector]) => button.matches(selector));
            if (!match) return;
            const [, action] = match;
            probe.clicks.push({
                button: action, atMs: performance.now(),
                filmPlaying: Boolean(document.querySelector("#intro-guide")?.classList.contains("is-cinema")),
            });
            // Observe before Create runs so the spawn is timed when the HUD confirms it.
            if (action !== "create" || tileObserver) return;
            const label = document.querySelector<HTMLElement>(place);
            if (!label) return;
            tileObserver = new MutationObserver(() => {
                const tile = label.dataset.tile;
                if (tile && tile !== probe.tiles.at(-1)?.tile) probe.tiles.push({ tile, atMs: performance.now() });
            });
            tileObserver.observe(label, { attributeFilter: ["data-tile"] });
        }, { capture: true });
        window.addEventListener("focusin", ({ target }) => {
            if (target instanceof HTMLElement && target.id === "picker-title") probe.pickerFocusedAt ??= performance.now();
        });
        window.addEventListener("keydown", (event) => {
            if (event.code !== "ArrowDown" || !tileObserver || probe.heldAt !== undefined) return;
            probe.heldAt = event.timeStamp;
            const sampleFrame = (now: number) => {
                if (probe.releasedAt !== undefined) return;
                probe.frames.push(now);
                requestAnimationFrame(sampleFrame);
            };
            requestAnimationFrame(sampleFrame);
        }, { capture: true });
        window.addEventListener("keyup", (event) => {
            if (event.code !== "ArrowDown" || probe.heldAt === undefined) return;
            probe.releasedAt = performance.now();
            tileObserver?.disconnect();
        }, { capture: true });
    }, { place, clickTargets });

    target.searchParams.set("perf", "1");
    await page.goto(target.href, { waitUntil: "domcontentloaded" });
    const buttons = {
        skip: page.getByRole("button", { name: "Skip intro", exact: true }),
        enter: page.getByRole("button", { name: /^Enter the Valley/ }),
        create: page.getByRole("button", { name: "Create farm", exact: true }),
    };
    const runnerPerformance = typeof performance === "undefined" ? undefined : performance;
    const runnerNow = runnerPerformance ? () => runnerPerformance.now() : Date.now;
    const awaitedClickMs = new Map<EntryClick, number>();
    async function click(button: EntryClick) {
        const start = runnerNow();
        await buttons[button].click();
        awaitedClickMs.set(button, runnerNow() - start);
    }
    await buttons.skip.waitFor();
    if (mode === "skip") await click("skip");
    if (mode === "watch") await page.getByRole("button", { name: "Replay story", exact: true }).waitFor({ timeout: 25_000 });
    await click("enter");
    await click("create");
    await page.locator(`${place}[data-tile="${spawn}"]`).waitFor();
    // A move counts once the 3D world draws it. The world reports data-world="3d" after its first build.
    await page.locator('.farm-render[data-world="3d"] #farm-world').waitFor({ timeout: 15_000 });
    await page.keyboard.down("ArrowDown");
    try {
        await page.waitForFunction(([zone, x]) => (window as ProbeWindow).firstPlayProbe?.tiles.some(({ tile }) => {
            const [currentZone, currentX, currentZ] = tile.split(":");
            return currentZone === zone && currentX === x && Number(currentZ) >= 3;
        }), seam.split(":"), { timeout: 12_000 });
    } catch (error) {
        const tile = await page.locator(place).getAttribute("data-tile");
        throw new Error(`Held ArrowDown from Home Farm and ended at ${tile}`, { cause: error });
    } finally {
        await page.keyboard.up("ArrowDown");
    }

    const probe = await page.evaluate(() => (window as ProbeWindow).firstPlayProbe);
    if (!probe) throw new Error("Missing first-play probe.");
    const marks = await page.evaluate(() => {
        const entries = ["intro-ready", "room-join", "key-to-movement", "district-crossing", "district-paint"] as const;
        const read = (name: string) => {
            const entry = performance.getEntriesByName("mythmeadow:" + name)[0] as PerformanceMeasure | undefined;
            if (!entry) return undefined;
            const detail = entry.detail as { predicted?: boolean } | undefined;
            return { startMs: entry.startTime, durationMs: entry.duration, predicted: detail?.predicted === true };
        };
        return entries.map(read);
    });
    const enter = probe.clicks.find(({ button }) => button === "enter");
    const skipped = probe.clicks.some(({ button, filmPlaying }) => button === "skip" && filmPlaying);
    const plannedClicks = [...awaitedClickMs.keys()];
    if (!enter || enter.filmPlaying !== (mode === "enter") || skipped !== (mode === "skip") ||
        probe.clicks.length !== plannedClicks.length || plannedClicks.some((button, index) => probe.clicks[index]?.button !== button)) {
        throw new Error(`Unexpected intro state for ${mode}: ${JSON.stringify(probe.clicks)}`);
    }

    const [introReady, roomJoin, firstMove, crossing, districtPaint] = marks;
    const [confirmedSpawn, firstConfirmedMove] = probe.tiles;
    if (!introReady || !roomJoin || !firstMove || !crossing || !districtPaint ||
        probe.pickerFocusedAt === undefined ||
        probe.heldAt === undefined || probe.releasedAt === undefined || firstMove.startMs < probe.heldAt ||
        confirmedSpawn?.tile !== spawn || confirmedSpawn.atMs > probe.heldAt ||
        !firstConfirmedMove || firstConfirmedMove.atMs < probe.heldAt || !probe.tiles.some(({ tile }) => tile === seam) ||
        (solo ? roomSockets !== 0 || roomReservations !== 0 : roomSockets !== 1) || pageErrors.length) {
        const { pickerFocusedAt, tiles, heldAt } = probe;
        throw new Error(`Incomplete first play: ${JSON.stringify({ mode, roomMode, marks, pickerFocusedAt, tiles,
            heldAt, roomReservations, roomSockets, pageErrors })}`);
    }

    const firstMoveAt = firstMove.startMs + firstMove.durationMs;
    const startupPayload = await page.evaluate((firstMoveAt) => {
        const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
        if (!navigation) throw new Error("Missing first-play navigation timing.");
        const responses = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
            .filter(({ name, responseEnd }) => name.startsWith(location.origin + "/") && responseEnd <= firstMoveAt);
        return {
            responses: responses.length + 1,
            encodedBytes: responses.reduce((bytes, entry) => bytes + entry.encodedBodySize, navigation.encodedBodySize),
            largestAssets: responses.filter(entry => new URL(entry.name).pathname.startsWith("/assets/"))
                .toSorted((a, b) => b.encodedBodySize - a.encodedBodySize).slice(0, 5)
                .map(entry => ({ path: new URL(entry.name).pathname, bytes: entry.encodedBodySize })),
        };
    }, firstMoveAt);
    const windowMs = 300;
    const firstFrame = probe.frames[0];
    const lastFrame = probe.frames.at(-1);
    if (firstFrame === undefined || lastFrame === undefined ||
        firstFrame > crossing.startMs - windowMs || lastFrame < crossing.startMs + windowMs) {
        throw new Error("Held walk did not sample both sides of the crossing.");
    }
    const intervals = probe.frames.slice(1).map((end, index) => {
        const start = probe.frames[index]!;
        return { start, end, ms: end - start };
    });
    const work = await page.evaluate(({ from, through }) => {
        const names = ["hud-update", "creature-bake", "confirm-to-paint", "district-mesh", "district-dress"];
        return names.map((name) => {
            const samples = performance.getEntriesByName(`mythmeadow:${name}`, "measure")
                .filter(({ startTime }) => startTime >= from && startTime <= through)
                .map(({ duration }) => duration);
            return { name, samples };
        });
    }, { from: probe.heldAt, through: probe.releasedAt });
    const roundMs = (ms: number) => Math.round(ms * 10) / 10;
    const summarize = (samples: number[]) => {
        if (!samples.length) throw new Error("No animation frames in the sample.");
        const sorted = samples.sort((a, b) => a - b);
        return {
            intervals: sorted.length,
            medianMs: roundMs(sorted[Math.ceil(sorted.length * .5) - 1]!),
            p95Ms: roundMs(sorted[Math.ceil(sorted.length * .95) - 1]!),
            maxMs: roundMs(sorted.at(-1)!),
            over50Ms: sorted.filter((ms) => ms > 50).length,
        };
    };
    // Name the display and the WebGPU adapter in every sample.
    const display = await page.evaluate(async () => {
        const info = (await navigator.gpu?.requestAdapter())?.info;
        return { devicePixelRatio, gpu: info ? [info.vendor, info.architecture, info.description].filter(Boolean).join(" ") || "unnamed" : "unavailable" };
    });
    return {
        mode,
        roomMode,
        ...display,
        introReadyMs: roundMs(introReady.startMs),
        opening: {
            awaitClock: runnerPerformance ? "monotonic" : "wall",
            clicks: probe.clicks.map(({ button, atMs }) => ({
                button, atMs: roundMs(atMs), awaitedMs: roundMs(awaitedClickMs.get(button)!),
            })),
            pickerFocusMs: roundMs(probe.pickerFocusedAt),
            roomJoinStartMs: roundMs(roomJoin.startMs),
            spawnConfirmedMs: roundMs(confirmedSpawn.atMs),
            keyDownMs: roundMs(probe.heldAt),
        },
        roomJoinMs: roundMs(roomJoin.durationMs),
        firstMoveMs: roundMs(firstMoveAt),
        startupPayload,
        keyToMovementMs: roundMs(firstMove.durationMs),
        predicted: firstMove.predicted,
        firstConfirmedMove: { tile: firstConfirmedMove.tile, atMs: roundMs(firstConfirmedMove.atMs) },
        districtCrossingMs: roundMs(crossing.startMs),
        districtPaintMs: roundMs(districtPaint.durationMs),
        lastConfirmedTile: probe.tiles.at(-1)!.tile,
        roomReservations,
        roomSockets,
        held: summarize(intervals.map(({ ms }) => ms)),
        beforeCrossing: summarize(intervals.filter(({ end }) => end < crossing.startMs - windowMs).map(({ ms }) => ms)),
        aroundCrossing: summarize(intervals.filter(({ start, end }) =>
            end >= crossing.startMs - windowMs && start <= crossing.startMs + windowMs).map(({ ms }) => ms)),
        heldMeasures: Object.fromEntries(work.map(({ name, samples }) => [name, samples.length ? summarize(samples) : { intervals: 0 }])),
    };
}

type BrowserName = "chromium" | "webkit" | "firefox";
type Sample = Awaited<ReturnType<typeof measureFirstPlay>>;

/** The three values `first-play-budget.e2e.ts` enforces, in print order. */
const budgeted = [
    { label: "startup bytes", unit: "B", read: (sample: Sample) => sample.startupPayload.encodedBytes },
    { label: "first move", unit: "ms", read: (sample: Sample) => sample.firstMoveMs },
    { label: "district paint", unit: "ms", read: (sample: Sample) => sample.districtPaintMs },
] as const;

const budgetLine = (sample: Sample) => budgeted.map(({ label, unit, read }) => `${label} ${read(sample)} ${unit}`).join(" · ");

/** Print each sample's budgeted values, then their minimum, median and maximum. */
function summarize(group: string, samples: Sample[]) {
    console.log(`${group} · ${samples.length} runs`);
    for (const [index, sample] of samples.entries()) console.log(`  run ${index + 1}: ${budgetLine(sample)}`);
    for (const { label, unit, read } of budgeted) {
        const sorted = samples.map(read).toSorted((a, b) => a - b);
        const middle = sorted.length / 2;
        const median = sorted.length % 2 ? sorted[Math.floor(middle)]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
        console.log(`  ${label}: min ${sorted[0]} · median ${median} · max ${sorted.at(-1)} ${unit}`);
    }
}

async function run(url: string, mode: EntryMode, repeat: number, server: "fresh" | "exercised",
    browserName: BrowserName, dpr: number, walk: ReturnWalk) {
    const browser = browserName === "firefox" ? await firefox.launch() : browserName === "webkit" ? await webkit.launch() :
        await chromium.launch({ chromiumSandbox: true, ...browserLaunch.gpu });
    try {
        const context = await browser.newContext({ ...firstPlayDisplay, deviceScaleFactor: dpr, reducedMotion: "no-preference" });
        const page = await context.newPage();
        const tour = walk.legs ? await traceReturns(page) : undefined;
        const sample = await measureFirstPlay(page, url, mode);
        const crossings = await tour?.(walk);
        console.log(JSON.stringify({ repeat, server, [browserName]: browser.version(), ...sample, crossings }));
        return sample;
    } finally {
        await browser.close();
    }
}

if (import.meta.main) {
    const { values } = parseArgs({ options: {
        browser: { type: "string" },
        mode: { type: "string" },
        "compare-solo": { type: "boolean" },
        "compare-warm": { type: "boolean" },
        dpr: { type: "string" },
        returns: { type: "string" },
        "sprint-returns": { type: "boolean" },
        runs: { type: "string" },
        function: { type: "boolean" },
    } });
    if (values.function) {
        console.log(measureFirstPlay.toString());
    } else {
        startJob("timing");
        const selected = entryModes.find((mode) => mode === values.mode);
        if (values.mode !== undefined && !selected) throw new Error("Choose --mode enter, skip or watch.");
        const returns = Number(values.returns ?? 0);
        if (!Number.isSafeInteger(returns) || returns < 0) throw new Error("Choose a nonnegative integer for --returns.");
        const walk = { legs: returns, sprint: Boolean(values["sprint-returns"]) };
        if (walk.sprint && !returns) throw new Error("A sprint comparison requires --returns.");
        const dpr = Number(values.dpr ?? firstPlayDisplay.deviceScaleFactor);
        if (!(dpr >= 1 && dpr <= 4)) throw new Error("Choose --dpr between 1 and 4.");
        const browser = values.browser ?? "chromium";
        if (browser !== "chromium" && browser !== "webkit" && browser !== "firefox") {
            throw new Error("Choose --browser chromium, firefox or webkit.");
        }
        const runs = Number(values.runs ?? 2);
        if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("Choose a positive integer for --runs.");
        const roomModes = values["compare-solo"] ? ["online", "solo"] : ["online"];
        const groups = new Map<string, Sample[]>();
        const record = (group: string, sample: Sample) => groups.set(group, [...groups.get(group) ?? [], sample]);
        for (const mode of selected ? [selected] : entryModes) {
            for (let repeat = 1; repeat <= runs; repeat++) {
                for (const roomMode of roomModes) {
                    const farm = await startFarmServer();
                    try {
                        const url = new URL(farm.url);
                        if (roomMode === "solo") url.searchParams.set("solo", "1");
                        record(`${mode} ${roomMode} fresh`, await run(url.href, mode, repeat, "fresh", browser, dpr, walk));
                        if (values["compare-warm"]) {
                            record(`${mode} ${roomMode} exercised`, await run(url.href, mode, repeat, "exercised", browser, dpr, walk));
                        }
                    } finally {
                        await farm.close();
                    }
                }
            }
        }
        for (const [group, samples] of groups) summarize(group, samples);
    }
}
