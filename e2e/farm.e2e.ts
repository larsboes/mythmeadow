import { Database } from "bun:sqlite";
import type { Page } from "@playwright/test";
import { expect, roomTraffic, test as base, throttlePage } from "./browser-test";
import { accountKeyStorage } from "../src/domain/cloud-save";
import { addCreature, emptyRoster } from "../src/domain/creature-roster";
import { FARM_GATE, regionLandmarks } from "../src/domain/map";
import { dewfinIndex } from "../src/domain/offshore";
import { SALTMARROW_JETTY } from "../src/domain/regions/coast";
import { personalFixture } from "../src/tests/fixtures/personal";
import { worldSave } from "../src/tests/game/checkpoint-fixture";
import { species } from "../src/domain/progression";
import { Channel, Form, Stage } from "../src/domain/story";
import { districts, type ValleyPosition } from "../src/domain/valley-map";
import { Zone } from "../src/domain/zone";
import { hashAccountKey } from "../src/server/cloud-api";
import { startFarmServer } from "./farm-server";
import { captureInvite, copyInvite } from "./invite";
import { holdUntil, reachDistrict, selectDistrict, waitForTile } from "./map-route";

type Farm = Awaited<ReturnType<typeof startFarmServer>>;
const test = base.extend<{ farm: Farm }>({
    farm: async ({}, use) => {
        const farm = await startFarmServer();
        try {
            await use(farm);
        } finally {
            await farm.close();
        }
    },
});

const location = (page: Page) => page.locator("#place-name");

type Correction = { end: string; predicted: number[]; confirmed?: number[]; ms: number };

/**
 * Movement previews the room did not confirm. On CI, the room server and a software-rendered
 * Chromium share two vCPUs, so a correct step can take longer than the 400 ms preview window to
 * confirm. CI therefore ignores `expired` marks and still fails on any other kind. Locally every
 * correction fails the test. Tile assertions still catch a step the room rejected.
 */
async function unexpectedCorrections(page: Page): Promise<Correction[]> {
    const marks = await page.evaluate(() => performance.getEntriesByName("mythmeadow:movement-preview-correction")
        .map((entry) => ({ ...(entry as PerformanceMeasure).detail, ms: Math.round(entry.duration) })));
    return process.env.CI ? marks.filter(({ end }: Correction) => end !== "expired") : marks;
}
const starterRoster = addCreature(emptyRoster, species.findIndex(({ key }) => key === "mosskip"), false)!;
const crops = (page: Page) => page.locator("#inventory");
const harvest = (page: Page) => page.getByRole("button", { name: "Harvest", exact: true });

async function enterFarm(page: Page, action: "Create farm" | "Join farm") {
    const picker = action === "Join farm" ? /^Choose your character to join/ : /^Enter the Valley/;
    await page.getByRole("button", { name: picker }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
    await expect(location(page)).toHaveText("Home Farm");
    await expect(location(page)).toBeVisible();
}

/**
 * Continue an owned farm at a saved tile, with every landmark found. The record goes straight into the server's
 * database, as an earlier session would have left it.
 */
async function continueAt(page: Page, farm: Farm, resume: ValleyPosition, { personal, query = "" }: { personal?: number[]; query?: string } = {}) {
    const key = `home:${crypto.randomUUID()}`;
    {
        using db = new Database(farm.databasePath);
        db.run("INSERT INTO homesteads (owner, data, revision) VALUES (?, ?, 1)",
            [hashAccountKey(key), JSON.stringify({ ...worldSave, discovered: 2 ** regionLandmarks.length - 1, resume })]);
    }
    await page.addInitScript(({ storage, key, personal }) => {
        if (localStorage.getItem(storage)) return;
        localStorage.setItem(storage, key);
        localStorage.setItem("mythmeadow:profile", JSON.stringify({ hasHomestead: true, personal }));
    }, { storage: accountKeyStorage, key, personal });
    await page.goto(`${farm.url}${query}`);
    await page.getByRole("button", { name: /^Continue/ }).click();
    await waitForTile(page, resume, 8000);
}

async function walkToCrop(page: Page) {
    // From either spawn, step onto the crop's row. The crop blocks further eastward movement.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.down("ArrowRight");
    try {
        await expect(harvest(page)).toBeEnabled();
    } finally {
        await page.keyboard.up("ArrowRight");
    }
}

test("a browser without a hardware WebGPU adapter gets one screen that names supported browsers", async ({ page, farm }, info) => {
    const traffic = roomTraffic(page);
    await page.addInitScript(() => {
        Object.defineProperty(navigator, "gpu", { value: { requestAdapter: async () => ({ info: { isFallbackAdapter: true } }) } });
    });
    await page.goto(farm.url);
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    const notice = page.getByRole("region", { name: "This browser can’t run Mythmeadow" });
    await expect(notice).toBeVisible();
    await expect(notice.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(notice.getByRole("listitem")).toHaveText([/Chrome or Edge/, /Safari 26/, /Firefox/]);
    await expect(page.getByRole("main")).toBeHidden();
    await expect(notice.getByText("Browsers offer WebGPU only on secure addresses")).toBeHidden();
    await expect(page.locator("#farm-world, .world-labels")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("world-unavailable.png") });
    expect(traffic).toEqual({ reservations: 0, sockets: 0 });
});

for (const [index, actor] of ["player", "villager"].entries()) {
    test(`a stalled ${actor} look finishes in the background after scene start`, async ({ page, farm }) => {
        const stalled = Promise.withResolvers<string>();
        const release = Promise.withResolvers<void>();
        let requests = 0;
        await page.route("**/*.mesh", async route => {
            if (requests++ === index) {
                stalled.resolve(route.request().url());
                await release.promise;
            }
            await route.continue();
        });
        try {
            await page.goto(farm.url);
            await enterFarm(page, "Create farm");
            const url = await stalled.promise;
            await expect(page.locator(".farm-render")).toHaveAttribute("data-world", "3d");
            const finished = page.waitForResponse(url);
            release.resolve();
            expect((await finished).ok()).toBe(true);
        } finally {
            release.resolve();
        }
    });
}

test.describe("opening film", () => {
    test.use({ reducedMotion: "no-preference" });

    test("Enter the Valley during playback reaches a confirmed first move", async ({ page, farm }) => {
        await page.addInitScript(() => {
            window.addEventListener("click", (event) => {
                if (!(event.target instanceof Element) || !event.target.closest("#enter-valley")) return;
                const canvas = document.querySelector<HTMLCanvasElement>("#intro-canvas")!;
                const painted = canvas.getContext("2d")!
                    .getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3]! > 0;
                performance.mark("test:enter-valley", { detail: {
                    playing: canvas.parentElement!.classList.contains("is-cinema"),
                    painted,
                } });
            }, { capture: true });
        });
        await page.goto(farm.url, { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /^Enter the Valley/ }).click();

        const clicks = await page.evaluate(() => performance.getEntriesByType("mark")
            .filter((mark) => mark.name === "test:enter-valley")
            .map((mark) => ({ ms: Math.round(mark.startTime), ...(mark as PerformanceMark).detail })));
        expect(clicks).toEqual([{ ms: expect.any(Number), playing: true, painted: true }]);
        await expect(page.locator("#intro-guide")).toBeHidden();
        await expect(page.locator(".intro-cinema-bar, .intro-cinema-replay, .is-cinema")).toHaveCount(0);
        await expect(page.locator("#intro-canvas")).toHaveJSProperty("width", 0);
        await expect(page.getByRole("heading", { name: "Choose your character" })).toBeFocused();
        await page.keyboard.press("Tab");
        expect(await page.locator("#picker").evaluate((picker) => picker.contains(document.activeElement))).toBe(true);
        await page.getByRole("button", { name: "Create farm", exact: true }).click();
        // The welcome shell already says Home Farm; wait for the room's confirmed spawn.
        await expect(location(page)).toHaveAttribute("data-tile", `${Zone.Farm}:3:4`);
        await page.keyboard.press("ArrowDown");
        await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 }, 2500);
        const moveMs = await page.evaluate(() => Math.round(performance.now()));
        console.info("Fresh intro:", { clicks, confirmedMoveByMs: moveMs });
    });

    for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 700 }]) {
        test(`Skip and Replay remain available at ${viewport.width}px`, async ({ page, farm }, info) => {
            await page.setViewportSize(viewport);
            await page.goto(farm.url);
            const enter = page.getByRole("button", { name: /^Enter the Valley/ });
            const skip = page.getByRole("button", { name: "Skip intro" });
            const replay = page.getByRole("button", { name: "Replay story" });
            const dawn = page.getByRole("button", { name: "Scene 1: Dawn" });
            const intro = page.locator("#intro-guide");
            await expect(dawn).toHaveAttribute("aria-pressed", "true");
            await expect(enter).toBeInViewport({ ratio: 1 });
            await expect(skip).toBeInViewport({ ratio: 1 });
            await expect(intro).toHaveCSS("transform", "none");
            await expect(intro).toHaveCSS("opacity", "1");
            await page.screenshot({ path: info.outputPath("fresh-intro.png") });
            await expect(skip).toBeVisible();
            await skip.click();
            await expect(skip).toBeHidden();
            await expect(replay).toBeVisible();
            await replay.click();
            await expect(dawn).toHaveAttribute("aria-pressed", "true");
            const home = page.getByRole("button", { name: "Scene 4: Home" });
            await home.click();
            await expect(home).toHaveAttribute("aria-pressed", "true");
            await enter.click();

            const guide = page.getByRole("button", { name: "Valley guide", exact: true });
            await guide.click();
            await expect(skip).toBeHidden();
            await expect(replay).toHaveCount(1);
            await replay.click();
            await expect(dawn).toHaveAttribute("aria-pressed", "true");
            await page.getByRole("button", { name: "Hide guide", exact: true }).click();
            await expect(page.locator(".intro-cinema-bar, .intro-cinema-replay")).toHaveCount(0);
        });
    }
});

test.describe("touch play", () => {
    test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 700 }, reducedMotion: "no-preference" });

    test("tap and hold work in portrait and across a district seam", async ({ page, farm, context }, info) => {
        await page.goto(`${farm.url}?perf=1`);
        const skip = page.getByRole("button", { name: "Skip intro" });
        if (await skip.isVisible()) await skip.tap();
        await enterFarm(page, "Create farm");
        await expect(page.locator("#intro-canvas")).toHaveJSProperty("width", 0);
        const touch = page.getByRole("group", { name: "Touch controls" });
        const south = touch.getByRole("button", { name: "Walk south" });
        const north = touch.getByRole("button", { name: "Walk north" });
        const run = touch.getByRole("button", { name: "Run" });
        await expect(touch).toBeInViewport();
        await south.tap();
        await expect(location(page)).toHaveAttribute("data-tile", "0:3:5");
        await run.tap();
        await expect(run).toHaveAttribute("aria-pressed", "true");
        const east = touch.getByRole("button", { name: "Walk east" });
        for (const x of [4, 5]) {
            await east.tap();
            await expect(location(page)).toHaveAttribute("data-tile", `0:${x}:5`);
        }
        await expect(harvest(page)).toBeEnabled();
        await touch.getByRole("button", { name: "Interact" }).tap();
        await expect(crops(page)).toHaveText("1");
        await page.screenshot({ path: info.outputPath("portrait.png") });

        await page.evaluate(() => performance.clearMeasures("mythmeadow:send-to-movement"));
        await reachDistrict(page, Zone.Willowbank, 20_000);
        const routePreviews = await page.evaluate(() => performance.getEntriesByName("mythmeadow:send-to-movement")
            .filter((entry) => (entry as PerformanceMeasure).detail.predicted).length);
        expect(routePreviews).toBeGreaterThan(1);
        await page.setViewportSize({ width: 780, height: 390 });
        await expect(touch).toBeInViewport();
        const [pad, scene] = await Promise.all([touch.boundingBox(), page.locator(".farm-render").boundingBox()]);
        expect(pad!.x).toBeGreaterThanOrEqual(scene!.x + scene!.width - 1);
        await page.screenshot({ path: info.outputPath("landscape.png") });

        const cdp = await context.newCDPSession(page);
        const box = (await north.boundingBox())!;
        await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
        });
        try {
            // The held direction must survive the seam and continue walking on the farm side.
            await expect(location(page)).toHaveAttribute("data-tile", new RegExp(`^0:${FARM_GATE[0]}:(?:1\\d|2[0-2])$`));
        } finally {
            await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        }
        await expect(north).not.toHaveAttribute("data-held");
        // Let the last in-flight step confirm, then check for movement over multiple run intervals.
        await page.waitForTimeout(200);
        const stopped = await location(page).getAttribute("data-tile");
        await page.waitForTimeout(350);
        await expect(location(page)).toHaveAttribute("data-tile", stopped!);
        const corrections = await unexpectedCorrections(page);
        expect(corrections, JSON.stringify(corrections)).toEqual([]);
    });
});

// The room test in src/tests/game/sprint-routes.test.ts walks to each district and sprints the same holds with the real
// step sender; this keeps the keys, the frames and the preview window. Every landmark is found, so the map travels at once.
test("sprint holds and reversals confirm across the coast border, stairs, and bridge", async ({ page, farm }, info) => {
    test.setTimeout(100_000);
    const [x, z] = districts[Zone.Coast]!.arrival;
    await continueAt(page, farm, { zone: Zone.Coast, x, z }, { query: "?perf=1" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const routes = [
        [Zone.Coast, "saltmarrow-stairs", [
            ["Right", Zone.CloverHollow, 1, 10], ["Left", Zone.Coast, 12, 10],
            ["Down", Zone.Coast, 12, 12], ["Up", Zone.Coast, 12, 10], ["Down", Zone.Coast, 12, 13],
        ]],
        [Zone.CloverHollow, "clover-bridge", [
            ["Up", Zone.CloverHollow, 23, 10], ["Left", Zone.CloverHollow, 3, 10], ["Right", Zone.CloverHollow, 8, 10],
            ["Up", Zone.CloverHollow, 8, 8], ["Down", Zone.CloverHollow, 8, 10],
        ]],
        [Zone.HighlandPines, "highland-stairs", [
            ["Up", Zone.HighlandPines, 10, 14], ["Down", Zone.HighlandPines, 10, 16],
        ]],
    ] as const;
    for (const [district, shot, steps] of routes) {
        await reachDistrict(page, district);
        const correction = "mythmeadow:movement-preview-correction";
        await page.evaluate((measure) => performance.clearMeasures(measure), correction);
        await page.keyboard.down("Shift");
        try {
            for (const [direction, zone, x, z] of steps) {
                await holdUntil(page, `Arrow${direction}`, { zone, x, z }, 4000);
            }
        } finally { await page.keyboard.up("Shift"); }
        const corrections = await unexpectedCorrections(page);
        expect(corrections, `${shot}: ${JSON.stringify(corrections)}`).toEqual([]);
        await page.screenshot({ path: info.outputPath(`${shot}.png`) });
    }
});

test("room entry does not wait for idle terrain warming", async ({ page, farm }) => {
    // Model a browser that gives us animation frames but no idle periods during entry.
    await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    await expect(location(page)).toHaveAttribute("data-tile", "0:3:4");
});

test("the four saved seed types display distinct mature silhouettes", async ({ page, farm }, info) => {
    const garden = [13, 23, 33, 43, 0];
    const homestead = {
        version: 2, garden, decor: [0, 0, 0, 0], town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 },
        discovered: 0, collectedForage: 0, market: 0, harvested: true,
        story: { stage: Stage.Waiting, channel: Channel.Dry, form: Form.Rillkin, experience: 0, proposal: 0 },
    };
    await page.addInitScript((value) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ homestead: value })), homestead);
    await page.goto(farm.url);
    await page.getByRole("button", { name: /^Continue/ }).click();
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 4 }, 8000);
    await page.keyboard.press("ArrowDown");
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 }, 2500);
    const tools = page.getByText("Tools", { exact: true });
    await tools.click();
    await expect(page.getByRole("button", { name: "Harvest plot", exact: true })).toBeEnabled();
    await tools.click();
    await page.screenshot({ path: info.outputPath("mature-crops.png") });
});

test("Continue restores the confirmed district and harvest after the server restarts", async ({ page, farm }) => {
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    await walkToCrop(page);
    await harvest(page).click();
    await expect(crops(page)).toHaveText("1");

    await reachDistrict(page, Zone.Willowbank, 20_000);
    const arrival = `${Zone.Willowbank}:${districts[Zone.Willowbank]!.arrival.join(":")}`;

    // Disconnect cleanly without clearing the browser's saved profile.
    await page.goto("about:blank");
    await farm.restart();
    await page.goto(farm.url);
    await page.getByRole("button", { name: /^Continue/ }).click();
    await expect(location(page)).toHaveText("Willowbank");
    await expect(location(page)).toHaveAttribute("data-tile", arrival);
    await expect(crops(page)).toHaveText("1");
});

test("solo play hosts the room in the tab and Continue restores it without a room socket", async ({ page, farm }) => {
    const sockets: string[] = [];
    page.on("websocket", (socket) => { if (new URL(socket.url()).pathname === "/game") sockets.push(socket.url()); });
    await page.goto(`${farm.url}?solo=1`);
    await enterFarm(page, "Create farm");
    await page.locator("#game-menu > summary").click();
    await expect(page.getByRole("button", { name: "Go online" })).toBeEnabled();
    await page.locator("#game-menu > summary").click();
    await walkToCrop(page);
    await harvest(page).click();
    await expect(crops(page)).toHaveText("1");
    await reachDistrict(page, Zone.Willowbank, 20_000);

    // pagehide leaves the local seat, which writes the final checkpoint to this browser.
    await page.goto("about:blank");
    await page.goto(`${farm.url}?solo=1`);
    await page.getByRole("button", { name: /^Continue/ }).click();
    await expect(location(page)).toHaveText("Willowbank");
    await expect(crops(page)).toHaveText("1");
    expect(sockets).toEqual([]);
});

test("a farm opens on this device when the room server cannot reserve a room", async ({ page, farm }) => {
    await page.route("**/rooms", (route) => route.abort());
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    await page.locator("#game-menu > summary").click();
    const goOnline = page.getByRole("button", { name: "Go online" });
    await goOnline.click();
    await expect(page.getByRole("status").filter({ hasText: "Still playing solo. Could not reach the room server." })).toBeVisible();
    await expect(goOnline).toBeEnabled();
    await page.keyboard.press("ArrowDown");
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 }, 2500);
});

const bramblefox = species.findIndex(({ key }) => key === "bramblefox");

// The verdict for each roster is a unit check in src/tests/domain/terrain.test.ts; this keeps the sign's place on screen.
test("the Clover Hollow trail sign appears beside the post and leaves with you", async ({ page, farm }) => {
    const personal = personalFixture({ roster: addCreature(starterRoster, bramblefox, false)! }); // Mosskip stays active.
    await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })), personal);
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    const zone = Zone.CloverHollow;
    await reachDistrict(page, zone);
    const sign = page.getByRole("status").filter({ hasText: "Briarwood Vale" });
    await expect(sign).toHaveCount(0);
    await holdUntil(page, "ArrowLeft", { zone, x: 14, z: 12 });
    await holdUntil(page, "ArrowDown", { zone, x: 14, z: 30 });
    await expect(sign).toHaveText("Briarwood Vale · Bramblefox opens the briar gap. You have one.");
    await expect(sign).toBeVisible();
    await expect(sign).toBeInViewport({ ratio: 1 });
    await holdUntil(page, "ArrowUp", { zone, x: 14, z: 25 });
    await expect(sign).toHaveCount(0);
});

test("the valley map distinguishes a gate unlocked by an owned companion from locked gates", async ({ page, farm }) => {
    await page.setViewportSize({ width: 390, height: 650 });
    const personal = personalFixture({ roster: addCreature(starterRoster, bramblefox, false)! }); // Mosskip stays active.
    await page.addInitScript((personal) => localStorage.setItem("mythmeadow:profile", JSON.stringify({ personal })), personal);
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    await page.getByRole("button", { name: "Valley map", exact: true }).click();

    const map = await selectDistrict(page, "Briarwood Vale");
    const gates = map.getByRole("list", { name: "Ability gates" });
    await expect(gates).toHaveText("Briar gap · Passable · Requires Bramblefox");
    await expect(gates).toBeInViewport({ ratio: 1 });
    await expect(map.locator('.map-gate-pin[data-passable="true"]')).toHaveAttribute("title", "Briar gap");
    await expect(map.locator('.map-gate-pin[data-passable="false"]')).toHaveCount(4);

    await selectDistrict(page, "Frostpeak Pass");
    await expect(gates).toHaveText("Frost drift · Locked · Requires Cindernewt");

    await selectDistrict(page, "Shellbank");
    await expect(gates).toHaveText("Buoy channel · Locked · Requires Dewfin or Tidefin");
    await expect(map.getByRole("button", { name: "Sail there" })).toBeDisabled();
});

// The room test in src/tests/game/shellbank-journey.test.ts sails both ways and continues at the jetty.
test("the jetty names the companion Shellbank needs, then Dewfin steers there to forage", async ({ page, farm }, info) => {
    const jetty = { zone: Zone.Coast, x: SALTMARROW_JETTY[0], z: SALTMARROW_JETTY[1] };
    const water = { ...jetty, z: jetty.z + 1 };
    // Every landmark is found, so the map can travel straight to the coast.
    const homestead = { ...worldSave, discovered: 2 ** regionLandmarks.length - 1 };
    await page.addInitScript((profile) => {
        const key = "mythmeadow:profile";
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(profile));
    }, { homestead, personal: personalFixture({ roster: starterRoster }) });
    await page.goto(farm.url);
    await page.getByRole("button", { name: /^Continue/ }).click();
    await waitForTile(page, { zone: Zone.Farm, x: 3, z: 4 }, 8000);
    await reachDistrict(page, Zone.Coast, 8000);
    await page.getByRole("button", { name: "Valley map", exact: true }).click();
    const map = await selectDistrict(page, "Saltmarrow Coast");
    await map.getByRole("button", { name: "Walk to jetty" }).click();
    await waitForTile(page, jetty, 20_000);
    await page.keyboard.down("ArrowDown");
    try {
        await expect(page.locator("#walk-feedback")).toContainText("Requires Dewfin or Tidefin");
    } finally { await page.keyboard.up("ArrowDown"); }
    await expect(location(page)).toHaveAttribute("data-tile", `${jetty.zone}:${jetty.x}:${jetty.z}`);

    // Keep Mosskip active: the crossing uses the whole roster, not the follower slot.
    const personal = personalFixture({ roster: addCreature(starterRoster, dewfinIndex, false)! });
    await farm.restart();
    await page.evaluate((personal) => {
        const key = "mythmeadow:profile";
        localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key) ?? "{}"), personal }));
    }, personal);
    await page.reload();
    await page.getByRole("button", { name: /^Continue/ }).click();
    await waitForTile(page, jetty, 8000);
    await holdUntil(page, "ArrowDown", water);
    await page.keyboard.press("ArrowLeft");
    await expect(location(page)).toHaveAttribute("data-tile", `${water.zone}:${water.x}:${water.z}`);
    await page.screenshot({ path: info.outputPath("riding-to-shellbank.png") });
    await reachDistrict(page, Zone.Shellbank, 15_000);
    await page.screenshot({ path: info.outputPath("shellbank-pier.png") });
    for (const [key, x, z] of [["ArrowDown", 4, 7], ["ArrowRight", 5, 7]] as const) {
        await holdUntil(page, key, { zone: Zone.Shellbank, x, z });
    }
    await page.getByText("Tools", { exact: true }).click();
    const oyster = page.getByRole("button", { name: "Forage Pearl Oyster" });
    await oyster.click();
    await expect(oyster).toBeHidden();
});

test("an invited guest sees the owner harvest the shared crop without receiving it", async ({ page, farm, browser }) => {
    await captureInvite(page);
    await page.goto(farm.url);
    await enterFarm(page, "Create farm");
    const invite = await copyInvite(page);

    const guestContext = await browser.newContext({ reducedMotion: "reduce" });
    try {
        const guest = await guestContext.newPage();
        await throttlePage(guest);
        await guest.goto(invite);
        await enterFarm(guest, "Join farm");
        await walkToCrop(guest);
        await walkToCrop(page);
        await expect(crops(guest)).toHaveText("0");

        await harvest(page).click();
        await expect(crops(page)).toHaveText("1");
        await expect(harvest(guest)).toBeHidden();
        await expect(crops(guest)).toHaveText("0");

        // Verify shared scenery atmosphere parity & Valley Hub Workshop/Journal in live co-op.
        const hostAtmo = await page.locator("#time-weather").textContent();
        const guestAtmo = await guest.locator("#time-weather").textContent();
        expect(guestAtmo).toBe(hostAtmo);

        // Both clients draw the 3D world.
        for (const client of [page, guest]) await expect(client.locator('.farm-render[data-world="3d"] #farm-world')).toBeVisible();

        // Open Valley Hub via Menu on host and verify Charm Workshop & Field Journal render live data.
        const menuOpen = await page.locator("#game-menu").evaluate((el) => (el as HTMLDetailsElement).open);
        if (!menuOpen) await page.locator("#game-menu > summary").click();
        await page.locator("#open-valley-hub").click();
        const hub = page.getByRole("dialog", { name: /Valley Charter/ });
        await expect(hub).toBeVisible();
        await expect(hub.locator("#hub-workshop")).toContainText("Charm Workshop");
        await expect(hub.locator("#hub-dex")).toContainText("Valley Field Journal");
        await hub.getByRole("button", { name: "Close", exact: true }).click();
    } finally {
        await guestContext.close();
    }
});
