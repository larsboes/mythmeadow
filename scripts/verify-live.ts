/**
 * Check a deployed server the way two friends meet on it, in two isolated headless Chromium profiles.
 *
 *   bun run verify:live <url>
 *
 * The URL is the game origin, such as https://farm.example.net. Plain http works only on a loopback
 * host, because WebGPU needs a secure context. Each run creates one disposable farm in a profile that
 * the script discards, so the farm is never reopened. The steps stop at the first failure. The
 * command prints one line per step and exits 1 when a step fails or the page requested a missing file.
 */
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import { browserLaunch } from "../e2e/browser-launch";
import { captureInvite, copyInvite } from "../e2e/invite";
import { waitForTile } from "../e2e/map-route";
import { Zone } from "../src/domain/zone";
import { startJob } from "./test-job";

const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parseOrigin(text: string | undefined) {
    if (!text) throw new Error("Usage: bun run verify:live <url>");
    const url = new URL(text);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback.has(url.hostname))) {
        throw new Error(`Use an https URL. Plain http is accepted only on a loopback host; got ${url.origin}.`);
    }
    return new URL("/", url);
}

type Step = { name: string; run: () => Promise<string | void> };

/** Run steps in order. Print each result and skip the rest after the first failure. */
async function runSteps(steps: Step[]) {
    let failed = false;
    for (const { name, run } of steps) {
        if (failed) {
            console.log(`skip  ${name}`);
            continue;
        }
        const start = performance.now();
        try {
            const detail = await run();
            console.log(`pass  ${name} (${Math.round(performance.now() - start)} ms)${detail ? ` · ${detail}` : ""}`);
        } catch (error) {
            failed = true;
            console.log(`FAIL  ${name}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
        }
    }
    return !failed;
}

const place = (page: Page) => page.locator("#place-name");
const harvest = (page: Page) => page.getByRole("button", { name: "Harvest", exact: true });
const ownerSpawn = { zone: Zone.Farm, x: 3, z: 4 };

/** Record each missing file and each uncaught page error, labelled by profile. */
function watch(page: Page, label: string, missing: string[], errors: string[]) {
    page.on("response", (response) => {
        if (response.status() === 404) missing.push(`${label} ${response.request().method()} ${response.url()}`);
    });
    page.on("pageerror", (error) => errors.push(`${label} ${error.message}`));
}

async function confirmWorld(page: Page) {
    await page.locator('.farm-render[data-world="3d"] #farm-world').waitFor({ timeout: 30_000 });
}

/** Poll `check` until it is true. Playwright's retrying `expect` belongs to its test runner. */
async function until(check: () => Promise<boolean>, message: string, timeout = 10_000) {
    const deadline = Date.now() + timeout;
    while (!await check().catch(() => false)) {
        if (Date.now() > deadline) throw new Error(message);
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
}

/** The pins on the valley map, by title. Each player sees one pin per farmer, including "You". */
async function mapPins(page: Page) {
    await page.getByRole("button", { name: "Valley map", exact: true }).click();
    const pins = page.locator(".map-player-pin");
    await until(async () => await pins.count() >= 2, "fewer than two map pins").catch(() => undefined);
    const titles = await pins.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("title") ?? ""));
    await page.getByRole("button", { name: "Close map" }).click();
    return titles.sort();
}

async function verify(origin: URL) {
    const missing: string[] = [];
    const errors: string[] = [];
    const browser = await chromium.launch(browserLaunch.gpu);
    const contexts: BrowserContext[] = [];
    const profile = async (label: string) => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
        contexts.push(context);
        const page = await context.newPage();
        page.setDefaultTimeout(15_000);
        page.setDefaultNavigationTimeout(30_000);
        watch(page, label, missing, errors);
        return page;
    };
    try {
        const owner = await profile("A");
        const friend = await profile("B");
        await captureInvite(owner);
        let invite = "";
        let harvestTile = "";
        const passed = await runSteps([
            { name: "/healthz answers ok", run: async () => {
                const response = await fetch(new URL("/healthz", origin), { signal: AbortSignal.timeout(10_000) });
                const body = (await response.text()).trim();
                if (!response.ok || body !== "ok") throw new Error(`HTTP ${response.status}: ${body.slice(0, 80)}`);
            } },
            { name: "A creates a disposable farm in the 3D world", run: async () => {
                await owner.goto(origin.href);
                await owner.getByRole("button", { name: /^Enter the Valley/ }).click();
                await owner.getByRole("button", { name: "Create farm", exact: true }).click();
                await waitForTile(owner, ownerSpawn, 30_000);
                await confirmWorld(owner);
            } },
            { name: "A copies the invite", run: async () => {
                invite = await copyInvite(owner);
                await owner.locator("#game-menu > summary").click();
                // Print only the origin. The query holds the room code, which admits anyone who has it.
                const named = new URL(invite).origin;
                if (named !== origin.origin) throw new Error(`The invite names another origin: ${named}`);
                return `invite on ${named}`;
            } },
            { name: "B joins with the invite", run: async () => {
                await friend.goto(invite);
                await friend.getByRole("button", { name: /^Choose your character to join/ }).click();
                await friend.getByRole("button", { name: "Join farm", exact: true }).click();
                await place(friend).and(friend.locator('[data-tile^="0:"]')).waitFor({ timeout: 30_000 });
                await confirmWorld(friend);
                return `spawn ${await place(friend).getAttribute("data-tile")}`;
            } },
            { name: "A and B see each other on the valley map", run: async () => {
                const seen = [await mapPins(owner), await mapPins(friend)];
                for (const [index, pins] of seen.entries()) {
                    if (pins.length !== 2 || !pins.includes("You")) {
                        throw new Error(`${index ? "B" : "A"} sees pins ${JSON.stringify(pins)}; expected You and the other farmer`);
                    }
                }
                return seen.map((pins, index) => `${index ? "B" : "A"}: ${pins.join(", ")}`).join("; ");
            } },
            { name: "A harvests the crop", run: async () => {
                // Step onto the crop's row, then hold east. The crop blocks the walk beside it.
                await owner.keyboard.press("ArrowDown");
                await owner.keyboard.down("ArrowRight");
                try { await until(() => harvest(owner).isEnabled(), "The Harvest button never became enabled"); }
                finally { await owner.keyboard.up("ArrowRight"); }
                await harvest(owner).click();
                await owner.locator("#inventory").filter({ hasText: /^1$/ }).waitFor();
                harvestTile = await place(owner).getAttribute("data-tile") ?? "";
                return `crops 1 at ${harvestTile}`;
            } },
            { name: "A reloads and Continue restores the farm", run: async () => {
                await friend.context().close();
                await owner.reload();
                await owner.getByRole("button", { name: /^Continue/ }).click();
                const [zone, x, z] = harvestTile.split(":").map(Number);
                await waitForTile(owner, { zone: zone!, x: x!, z: z! }, 30_000);
                await owner.locator("#inventory").filter({ hasText: /^1$/ }).waitFor();
                await confirmWorld(owner);
                return `resumed at ${harvestTile} with 1 crop`;
            } },
            { name: "No request answered 404", run: async () => {
                if (missing.length) throw new Error(`${missing.length} missing: ${missing.slice(0, 5).join(", ")}`);
            } },
            { name: "No uncaught page error", run: async () => {
                if (errors.length) throw new Error(`${errors.length}: ${errors.slice(0, 3).join(" | ")}`);
            } },
        ]);
        // A failed step skips the 404 step. Still name the missing files, since they often explain the failure.
        if (!passed && missing.length) console.log(`404s so far: ${missing.join(", ")}`);
        return passed;
    } finally {
        for (const context of contexts) await context.close().catch(() => undefined);
        await browser.close();
    }
}

if (import.meta.main) {
    const origin = parseOrigin(process.argv[2]);
    startJob("background");
    console.log(`Mythmeadow live check · ${origin.origin}`);
    const passed = await verify(origin);
    console.log(passed ? "PASS" : "FAIL");
    process.exit(passed ? 0 : 1);
}
