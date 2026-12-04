import { IntentMessageKind } from "@dylanebert/shallot/multiplayer";
import type { Page } from "@playwright/test";
import { Zone } from "../src/domain/zone";
import { manualStepInterval, previewWindowMs } from "../src/client/movement-timing";
import { expect, test as base } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { waitForTile } from "./map-route";

const test = base.extend<{ farm: Awaited<ReturnType<typeof startFarmServer>> }>({
    farm: async ({}, use) => {
        const farm = await startFarmServer();
        try { await use(farm); } finally { await farm.close(); }
    },
});
const farmTile = (z: number) => ({ zone: Zone.Farm, x: 3, z });
const location = (page: Page) => page.locator("#place-name");

async function enter(page: Page, url: string, search: string) {
    await page.goto(`${url}${search}`);
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await waitForTile(page, farmTile(4));
}

test("a keypad keyup with a different label releases the same physical key", async ({ page, farm, context }) => {
    await enter(page, farm.url, "?solo=1");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "ArrowDown", code: "Numpad2", location: 3 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "2", code: "Numpad2", location: 3 });
    await waitForTile(page, farmTile(5));
    // Several send intervals without another step, including after the first one is confirmed.
    await page.waitForTimeout(4 * manualStepInterval(false));
    await expect(location(page)).toHaveAttribute("data-tile", "0:3:5");
    await page.keyboard.press("ArrowUp");
    await waitForTile(page, farmTile(4));
});

test("window blur clears a hold even if the keyup never reaches the farm", async ({ page, farm }) => {
    await enter(page, farm.url, "?solo=1");
    await page.keyboard.down("ArrowDown");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    // A step already sent at keydown still belongs to the room.
    await waitForTile(page, farmTile(5));
    await page.waitForTimeout(4 * manualStepInterval(false));
    await expect(location(page)).toHaveAttribute("data-tile", "0:3:5");
    await page.keyboard.up("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await waitForTile(page, farmTile(4));
});

test("a released reversal survives two timely inputs reaching the room on the same tick", async ({ page, farm }) => {
    let delay = false;
    let batch = 0;
    await page.routeWebSocket("**/game?*", (socket) => {
        const server = socket.connectToServer();
        socket.onMessage((payload) => {
            if (delay && typeof payload !== "string" && payload.length >= 12 && payload.readUInt32LE(0) === IntentMessageKind.Records) {
                // The sender repeats unresolved records. Release the first record only with the reversal.
                const count = payload.readUInt32LE(4);
                if (count < 2) return;
                batch = count;
                delay = false;
            }
            server.send(payload);
        });
    });
    await enter(page, farm.url, "?perf=1");
    await location(page).evaluate((element) => {
        const observer = new MutationObserver(() => performance.mark("test:tile", { detail: element.dataset.tile }));
        observer.observe(element, { attributeFilter: ["data-tile"] });
    });
    delay = true;
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => batch).toBe(2);
    const confirmedTiles = () => page.evaluate(() => performance.getEntriesByName("test:tile")
        .map((entry) => (entry as PerformanceMark).detail as string)
        .filter((tile, index, list) => tile !== list[index - 1]));
    await expect.poll(confirmedTiles).toEqual(["0:3:5", "0:3:4"]);
    expect(await page.evaluate(() => performance.getEntriesByName("fablefurrow:movement-tap-retry").length)).toBe(1);
    await page.waitForTimeout(previewWindowMs);
    expect(await confirmedTiles()).toEqual(["0:3:5", "0:3:4"]);
});

test("a solo reversal at slow refresh is scheduled on the room's legal tick", async ({ page, farm }) => {
    await page.addInitScript(() => {
        const request = window.requestAnimationFrame.bind(window);
        let last = -Infinity;
        window.requestAnimationFrame = (callback) => {
            function frame(now: number) {
                // All game callbacks share a frame; limit only after entering the room.
                if (document.body?.dataset.limitFrames && now !== last && now - last < 115) { request(frame); return; }
                last = now;
                callback(now);
            }
            return request(frame);
        };
    });
    await enter(page, farm.url, "?solo=1&perf=1");
    await page.evaluate(() => new Promise<void>((ready) => {
        document.body.dataset.limitFrames = "1";
        requestAnimationFrame(() => ready());
    }));
    await page.keyboard.press("Shift+ArrowDown");
    await waitForTile(page, farmTile(5));
    await page.keyboard.press("Shift+ArrowUp");
    await waitForTile(page, farmTile(4), 5000);
    // This is scheduled on the first attempt, not recovered by the loopback retry.
    expect(await page.evaluate(() => performance.getEntriesByName("fablefurrow:movement-tap-retry").length)).toBe(0);
});

test("a stalled animation frame does not compress held move sends", async ({ page, farm }) => {
    const interval = manualStepInterval(false);
    const send = "fablefurrow:manual-step-send";
    const stall = "test:stalled-frame";
    await page.addInitScript(({ interval, send, stall }) => {
        const request = window.requestAnimationFrame.bind(window);
        let stalled = false;
        window.requestAnimationFrame = (callback) => request((now) => {
            if (!stalled) {
                const [first] = performance.getEntriesByName(send);
                if (first && now >= first.startTime + interval) {
                    stalled = true;
                    performance.mark(stall);
                    // Another callback consumed the frame before the movement callback ran.
                    const end = performance.now() + 2 * interval;
                    while (performance.now() < end) { /* deliberate test-only main-thread stall */ }
                }
            }
            callback(now);
        });
    }, { interval, send, stall });
    await enter(page, farm.url, "?perf=1");
    await page.keyboard.down("ArrowDown");
    try {
        await expect.poll(() => page.evaluate((name) => performance.getEntriesByName(name).length, send)).toBeGreaterThanOrEqual(3);
    } finally { await page.keyboard.up("ArrowDown"); }
    const { stalls, sends } = await page.evaluate(({ send, stall }) => ({
        stalls: performance.getEntriesByName(stall).length,
        sends: performance.getEntriesByName(send).map(({ startTime }) => startTime),
    }), { send, stall });
    expect(stalls).toBe(1);
    const gaps = sends.slice(1).map((at, i) => at - sends[i]!);
    expect(Math.min(...gaps), `send gaps: ${gaps.join(", ")}`).toBeGreaterThanOrEqual(interval);
});
