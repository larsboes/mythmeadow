import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { startFarmServer } from "../e2e/farm-server";

const entryModes = ["enter", "skip", "watch"] as const;
type EntryMode = (typeof entryModes)[number];
type Probe = {
    clicks: { button: string; filmPlaying: boolean }[];
    tiles: { tile: string; atMs: number }[];
    frames: number[];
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
    const entrance = "#enter-valley";
    const skipButton = ".intro-cinema-skip";
    const pageErrors: string[] = [];
    let roomSockets = 0;
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("websocket", (socket) => {
        if (new URL(socket.url()).pathname === "/game") roomSockets++;
    });
    page.setDefaultTimeout(8_000);
    page.setDefaultNavigationTimeout(15_000);
    await page.addInitScript(({ place, entrance, skipButton }) => {
        performance.setResourceTimingBufferSize(1_000);
        const probe: Probe = { clicks: [], tiles: [], frames: [] };
        (window as ProbeWindow).firstPlayProbe = probe;
        window.addEventListener("click", (event) => {
            const button = event.target instanceof Element && event.target.closest("button");
            if (!button || !button.matches(entrance + ", " + skipButton)) return;
            probe.clicks.push({
                button: button.matches(entrance) ? "enter" : "skip",
                filmPlaying: Boolean(document.querySelector("#intro-guide")?.classList.contains("is-cinema")),
            });
        }, { capture: true });

        let observer: MutationObserver | undefined;
        window.addEventListener("keydown", (event) => {
            if (event.code !== "ArrowDown" || probe.heldAt !== undefined) return;
            const label = document.querySelector<HTMLElement>(place);
            if (!label) return;
            probe.heldAt = event.timeStamp;
            const readTile = () => {
                const tile = label.dataset.tile;
                if (tile && tile !== probe.tiles.at(-1)?.tile) probe.tiles.push({ tile, atMs: performance.now() });
            };
            readTile();
            observer = new MutationObserver(readTile);
            observer.observe(label, { attributeFilter: ["data-tile"] });
            const sampleFrame = (now: number) => {
                if (probe.releasedAt !== undefined) return;
                probe.frames.push(now);
                requestAnimationFrame(sampleFrame);
            };
            requestAnimationFrame(sampleFrame);
        }, { capture: true });
        window.addEventListener("keyup", (event) => {
            if (event.code !== "ArrowDown" || !observer) return;
            probe.releasedAt = performance.now();
            observer.disconnect();
        }, { capture: true });
    }, { place, entrance, skipButton });

    const target = new URL(url);
    target.searchParams.set("perf", "1");
    await page.goto(target.href, { waitUntil: "domcontentloaded" });
    const skip = page.getByRole("button", { name: "Skip intro", exact: true });
    await skip.waitFor();
    if (mode === "skip") await skip.click();
    if (mode === "watch") await page.getByRole("button", { name: "Replay story", exact: true }).waitFor({ timeout: 25_000 });
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await page.locator(`${place}[data-tile="${spawn}"]`).waitFor();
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
            const entry = performance.getEntriesByName("fablefurrow:" + name)[0] as PerformanceMeasure | undefined;
            if (!entry) return undefined;
            const detail = entry.detail as { predicted?: boolean } | undefined;
            return { startMs: entry.startTime, durationMs: entry.duration, predicted: detail?.predicted === true };
        };
        return entries.map(read);
    });
    const enter = probe.clicks.find(({ button }) => button === "enter");
    const skipped = probe.clicks.some(({ button, filmPlaying }) => button === "skip" && filmPlaying);
    if (!enter || enter.filmPlaying !== (mode === "enter") || skipped !== (mode === "skip")) {
        throw new Error(`Unexpected intro state for ${mode}: ${JSON.stringify(probe.clicks)}`);
    }

    const [introReady, roomJoin, firstMove, crossing, districtPaint] = marks;
    const firstConfirmedMove = probe.tiles[1];
    if (!introReady || !roomJoin || !firstMove || !crossing || !districtPaint ||
        probe.heldAt === undefined || probe.releasedAt === undefined || firstMove.startMs < probe.heldAt ||
        probe.tiles[0]?.tile !== spawn || !firstConfirmedMove || !probe.tiles.some(({ tile }) => tile === seam) ||
        roomSockets !== 1 || pageErrors.length) {
        throw new Error(`Incomplete first play: ${JSON.stringify({ mode, marks, tiles: probe.tiles, roomSockets, pageErrors })}`);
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
        const names = ["scene-frame", "terrain-slice", "hud-update", "creature-bake", "confirm-to-paint"];
        return names.map((name) => {
            const samples = performance.getEntriesByName(`fablefurrow:${name}`, "measure")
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
    return {
        mode,
        introReadyMs: roundMs(introReady.startMs),
        roomJoinMs: roundMs(roomJoin.durationMs),
        firstMoveMs: roundMs(firstMoveAt),
        startupPayload,
        keyToMovementMs: roundMs(firstMove.durationMs),
        predicted: firstMove.predicted,
        firstConfirmedMove: { tile: firstConfirmedMove.tile, atMs: roundMs(firstConfirmedMove.atMs) },
        districtCrossingMs: roundMs(crossing.startMs),
        districtPaintMs: roundMs(districtPaint.durationMs),
        lastConfirmedTile: probe.tiles.at(-1)!.tile,
        roomSockets,
        held: summarize(intervals.map(({ ms }) => ms)),
        beforeCrossing: summarize(intervals.filter(({ end }) => end < crossing.startMs - windowMs).map(({ ms }) => ms)),
        aroundCrossing: summarize(intervals.filter(({ start, end }) =>
            end >= crossing.startMs - windowMs && start <= crossing.startMs + windowMs).map(({ ms }) => ms)),
        heldMeasures: Object.fromEntries(work.map(({ name, samples }) => [name, samples.length ? summarize(samples) : { intervals: 0 }])),
    };
}

async function run(url: string, mode: EntryMode, repeat: number, server: "fresh" | "exercised") {
    const browser = await chromium.launch({ chromiumSandbox: true });
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });
        const page = await context.newPage();
        const sample = await measureFirstPlay(page, url, mode);
        console.log(JSON.stringify({ repeat, server, chromium: browser.version(), ...sample }));
    } finally {
        await browser.close();
    }
}

if (import.meta.main) {
    const { values } = parseArgs({ options: {
        mode: { type: "string" },
        "compare-warm": { type: "boolean" },
        function: { type: "boolean" },
    } });
    if (values.function) {
        console.log(measureFirstPlay.toString());
    } else {
        const selected = entryModes.find((mode) => mode === values.mode);
        if (values.mode !== undefined && !selected) throw new Error("Choose --mode enter, skip or watch.");
        for (const mode of selected ? [selected] : entryModes) {
            for (const repeat of [1, 2]) {
                const farm = await startFarmServer();
                try {
                    await run(farm.url, mode, repeat, "fresh");
                    if (values["compare-warm"]) await run(farm.url, mode, repeat, "exercised");
                } finally {
                    await farm.close();
                }
            }
        }
    }
}
