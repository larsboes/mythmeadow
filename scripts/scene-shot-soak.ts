/** Repeat the same walk in two real 3D clients. Heap collection pauses the pages. Do not time frames here. */
import { chromium, expect, type Browser, type CDPSession, type Locator, type Page } from "@playwright/test";
import { chooseCharacter } from "../e2e/cast";
import { startFarmServer } from "../e2e/farm-server";
import { captureInvite, copyInvite } from "../e2e/invite";
import { browserLaunch } from "../e2e/browser-launch";
import { printBufferOwners } from "./shot-buffers";
import { startJob } from "./test-job";

const compareLooks = process.argv[2] === "--looks";
const minutes = Number(process.argv[2] ?? 30);
if ((!compareLooks && (!Number.isSafeInteger(minutes) || minutes < 1)) || process.argv.length > 3) {
    throw new Error("Usage: bun run soak [whole minutes, at least 1 | --looks]");
}
const canvas = '.farm-render[data-world="3d"] #farm-world';
const mib = (bytes: number) => (bytes / 1024 ** 2).toFixed(2);

async function sample(client: CDPSession, label: string) {
    await client.send("HeapProfiler.collectGarbage");
    const { usedSize, backingStorageSize } = await client.send("Runtime.getHeapUsage");
    const { nodes, jsEventListeners } = await client.send("Memory.getDOMCounters");
    console.log(`${label} · JS ${mib(usedSize)} MiB · backing ${mib(backingStorageSize)} MiB · ${nodes} nodes · ${jsEventListeners} listeners`);
}

async function walk(page: Page, x: number) {
    const place = page.locator("#place-name");
    await page.keyboard.press("ArrowDown");
    await expect(place).toHaveAttribute("data-tile", `0:${x}:5`);
    await page.keyboard.press("ArrowUp");
    await expect(place).toHaveAttribute("data-tile", `0:${x}:4`);
}

const guests = [
    { name: "Rowan", outfit: "" },
    { name: "Jun", outfit: "Ridge Runner" },
    { name: "Ren", outfit: "Orchard Social" },
] as const;

async function visit(browser: Browser, host: Page, url: string) {
    const errors: Error[] = [];
    const observe = (page: Page) => {
        page.on("pageerror", error => errors.push(error));
        page.on("console", message => {
            if (message.text().includes("3D avatar look unavailable")) errors.push(new Error(message.text()));
        });
    };
    observe(host);
    await captureInvite(host);
    await host.goto(url);
    await host.getByRole("button", { name: /^Enter the Valley/ }).click();
    await host.getByRole("button", { name: "Create farm", exact: true }).click();
    await host.locator(canvas).waitFor();
    await host.locator("#region-banner").waitFor({ state: "hidden" });
    await printBufferOwners(host, "Host before guest");
    const invite = await copyInvite(host);
    await host.locator("#game-menu > summary").click();
    // A second lap distinguishes growth per new look from growth on every join.
    for (const { name, outfit } of compareLooks ? [...guests, ...guests] : [guests[0]]) {
        const guest = await browser.newPage({ viewport: { width: 980, height: 850 } });
        observe(guest);
        await guest.goto(invite);
        await guest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await chooseCharacter(guest, name);
        if (outfit) {
            await guest.locator(".preset-picker summary").click();
            const preset = guest.locator("#style-collections").getByRole("button", { name: outfit });
            await preset.click();
            await expect(preset).toHaveAttribute("aria-pressed", "true");
        }
        await guest.getByRole("button", { name: "Join farm", exact: true }).click();
        await guest.locator(canvas).waitFor();
        const label = host.locator(".world-label").filter({ hasText: name });
        await expect(label).toBeVisible({ timeout: 15_000 });
        await guest.locator("#region-banner").waitFor({ state: "hidden" });
        if (compareLooks) await walk(guest, 4);
        else await soak(host, guest, label, errors);
        await guest.close();
        await expect(label).toHaveCount(0, { timeout: 15_000 });
        await printBufferOwners(host, compareLooks ? `Host after ${name} ${outfit || "Signature"}` : "Host after departure");
        if (errors.length) throw errors[0];
    }
}

async function soak(host: Page, guest: Page, label: Locator, errors: Error[]) {
    const owner = await host.context().newCDPSession(host);
    const visitor = await guest.context().newCDPSession(guest);
    const start = performance.now();
    const roundsPerMinute = 2;
    for (let minute = 0; minute <= minutes; minute++) {
        if (minute) {
            for (let i = 0; i < roundsPerMinute; i++) {
                await walk(guest, 4);
                await walk(host, 3);
                const deadline = start + (minute - 1 + (i + 1) / roundsPerMinute) * 60_000;
                await Bun.sleep(Math.max(0, deadline - performance.now()));
            }
        }
        await expect(host.locator(canvas)).toBeVisible();
        await expect(guest.locator(canvas)).toBeVisible();
        await expect(label).toBeVisible();
        if (errors.length) throw errors[0];
        const elapsed = Math.round((performance.now() - start) / 1000);
        await sample(owner, `${elapsed}s host`);
        await sample(visitor, `${elapsed}s guest`);
    }
    await printBufferOwners(host, "Host with guest");
}

startJob("background");
const farm = await startFarmServer();
try {
    const browser = await chromium.launch(browserLaunch.world3d);
    try {
        const host = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
        await visit(browser, host, farm.url);
    } finally {
        await browser.close();
    }
} finally {
    await farm.close();
}
