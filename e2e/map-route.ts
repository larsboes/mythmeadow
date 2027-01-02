import type { Page } from "@playwright/test";
import { districts, type ValleyPosition } from "../src/domain/valley-map";

/** Select a district button without matching its visit or ping metadata. */
export async function selectDistrict(page: Page, name: string) {
    const map = page.getByRole("dialog", { name: "Valley map" });
    await map.locator(".map-region-node").filter({ has: page.getByText(name, { exact: true }) }).click();
    return map;
}

/** Wait for the server-confirmed tile, not the district seam or the local movement preview. */
export async function waitForTile(page: Page, { zone, x, z }: ValleyPosition, timeout = 120_000) {
    const tile = `${zone}:${x}:${z}`;
    try {
        const arrival = await page.waitForFunction((tile) => {
            const current = document.querySelector<HTMLElement>("#place-name")?.dataset.tile;
            if (current === tile) return "arrived";
            return document.querySelector("#walk-feedback")?.textContent?.trim() || false;
        }, tile, { timeout });
        const result = await arrival.jsonValue();
        if (result !== "arrived") throw new Error(result || "Arrival was not confirmed.");
    } catch (cause) {
        const current = await page.locator("#place-name").getAttribute("data-tile");
        const reason = cause instanceof Error && cause.name !== "TimeoutError" ? `: ${cause.message}` : "";
        throw new Error(`Did not reach ${districts[zone]?.name ?? zone} (${x}, ${z}); last confirmed tile ${current ?? "unknown"}${reason}`, { cause });
    }
}

/** Walk or fast-travel through the real map UI and wait until the destination is confirmed. */
export async function reachDistrict(page: Page, zone: number, timeout?: number) {
    const district = districts[zone];
    if (!district) throw new Error(`Unknown district ${zone}`);
    const [x, z] = district.arrival;
    const current = await page.locator("#place-name").getAttribute("data-tile");
    if (current?.startsWith(`${zone}:`)) {
        if (current === `${zone}:${x}:${z}`) return;
        throw new Error(`Already in ${district.name}; the map cannot route within the current district.`);
    }
    await page.getByRole("button", { name: "Valley map", exact: true }).click();
    const map = await selectDistrict(page, district.name);
    await map.getByRole("button", { name: /^(Walk there|Sail there|Fast travel)$/ }).click();
    await waitForTile(page, { zone, x, z }, timeout);
}

/** Wait until every zone has its terrain and scenery. Needs `?perf=1`, which records a measure per finished district. */
export async function waitForScenery(page: Page, zones: Iterable<number>) {
    await page.waitForFunction((zones) => {
        const dressed = performance.getEntriesByName("mythmeadow:district-dress")
            .map((entry) => (entry as PerformanceMeasure).detail.district);
        return zones.every((zone) => dressed.includes(zone));
    }, [...zones], { timeout: 15_000 });
}

const tileOf = (page: Page) => page.locator("#place-name").getAttribute("data-tile");

/**
 * The confirmed tile once it has stopped changing for `quietMs`, so in-flight steps have landed.
 * The default outlasts the 400 ms preview window (`previewWindowMs`) plus one walking cooldown.
 */
async function settledTile(page: Page, quietMs = 600, timeout = 5000) {
    const deadline = Date.now() + timeout;
    let last = await tileOf(page);
    while (Date.now() < deadline) {
        await page.waitForTimeout(quietMs);
        const now = await tileOf(page);
        if (now === last) return now;
        last = now;
    }
    return last;
}

const reverse = { ArrowUp: "ArrowDown", ArrowDown: "ArrowUp", ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" } as const;
type ArrowKey = keyof typeof reverse;

/**
 * Wait for a confirmed tile at `target` or past it in the walking direction. While scenery is built, a page can
 * freeze for longer than a step. The target then passes unseen, and the avatar would walk on until the timeout.
 */
async function waitForReach(page: Page, key: ArrowKey, target: ValleyPosition, timeout: number) {
    const axis = key === "ArrowUp" || key === "ArrowDown" ? "z" : "x";
    const sign = key === "ArrowDown" || key === "ArrowRight" ? 1 : -1;
    const reached = await page.waitForFunction(({ target, axis, sign }) => {
        const [zone, x, z] = (document.querySelector<HTMLElement>("#place-name")?.dataset.tile ?? "").split(":").map(Number);
        if (zone === target.zone && ((axis === "x" ? x! : z!) - target[axis]) * sign >= 0) return "reached";
        return document.querySelector("#walk-feedback")?.textContent?.trim() || false;
    }, { target, axis, sign } as const, { timeout }).then(result => result.jsonValue(), () => "timeout");
    // Fail with the walk feedback and the last confirmed tile.
    if (reached !== "reached") await waitForTile(page, target, 500);
}

/**
 * Hold `key` until the room confirms `target`, then release it. A step already sent can still
 * confirm one tile past `target`, more often on slow CI runners. So let in-flight steps land,
 * then tap back until the avatar stands on `target` again.
 */
export async function holdUntil(page: Page, key: ArrowKey, target: ValleyPosition, timeout = 8000) {
    await page.keyboard.down(key);
    try { await waitForReach(page, key, target, timeout); }
    finally { await page.keyboard.up(key); }
    const tile = `${target.zone}:${target.x}:${target.z}`;
    for (let tries = 0; tries < 3; tries++) {
        if (await settledTile(page) === tile) return;
        await page.keyboard.press(reverse[key]);
    }
    await waitForTile(page, target, 2000);
}
