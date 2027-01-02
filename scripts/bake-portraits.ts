/**
 * Render chooser portraits, outfits, hairstyles and item pictures.
 * The editor loads these sheets instead of downloading each mesh and detail image before play.
 * Run after a mesh or preset changes. `--check` fails if a stored sheet is out of date.
 *
 *   bun run bake:portraits [--check [--fresh]]
 */
import { chromium } from "@playwright/test";
import { browserLaunch } from "../e2e/browser-launch";
import { parseArgs } from "node:util";
import { startJob } from "./test-job";
import { portraitKey } from "./portrait-cache";
import { resolve } from "node:path";
import { createServer } from "vite";
import { characters } from "../src/domain/characters";
import { testResources } from "./test-resources";

const root = resolve(import.meta.dirname, "..");
const { values: { check, fresh } } = parseArgs({ args: process.argv.slice(2), options: {
    check: { type: "boolean" }, fresh: { type: "boolean" },
} });
if (fresh && !check) throw new Error("Use --fresh with --check.");
/** The sheets that `bakeCards` paints for the whole cast, the longest first. */
const sharedSheets = ["clothing-cards", "hair-cards", "fitted-portraits", "villagers"];
/** Each painter keeps more than one core busy, so a fourth on a four-unit budget makes the bake slower. */
const painters = Math.max(1, testResources().units - 1);
/** A card creates about 100,000 short-lived faces. A large young generation frees them without copying. */
const painterLaunch = { ...browserLaunch.software, args: ["--js-flags=--max-semi-space-size=128"] };
const stamp = Bun.file(resolve(root, "test-results/verified-portraits.txt"));

startJob("background");
const browser = await chromium.launch(browserLaunch.software);
async function bake(cached = false): Promise<Record<string, string>> {
    const server = await createServer({
        root, configFile: false, logLevel: "error", worker: { format: "es" }, optimizeDeps: { noDiscovery: true },
        server: { host: "127.0.0.1", port: 0 },
    });
    const page = await browser.newPage();
    try {
        await server.listen();
        const url = new URL(server.resolvedUrls!.local[0]!);
        if (check) {
            // Byte equality cannot detect a blank gallery after a failed sheet request.
            url.searchParams.set("character", "mira");
            url.searchParams.set("solo", "1");
            await page.route("**/studio-cards-mira.webp", route => route.fulfill({ status: 503 }), { times: 1 });
            await page.goto(url.href);
            await page.waitForFunction(() => {
                const cards = document.querySelectorAll(".lookbook .edits .cut-art");
                const rack = document.querySelectorAll(".hangers .cut-art");
                return cards.length && rack.length && [...cards, ...rack].every(card =>
                    getComputedStyle(card).backgroundImage.includes("studio-cards-mira.webp?retry="));
            }, undefined, { timeout: 8_000 });
            console.info("Verified outfit cards and hangers after a failed sheet request.");
            if (cached) return {};
        }
        // Import the baker on a blank document on the Vite origin. Never animate the game behind a bake.
        const blank = new URL("/__portrait_bake", url).href;
        const result: Record<string, string> = {};
        const jobs = [...sharedSheets, ...characters.map(row => row.name)];
        async function work() {
            // One browser draws all its pages on one graphics thread. A browser per worker paints at the same time.
            const painter = await chromium.launch(painterLaunch);
            const page = await painter.newPage();
            await page.route(blank, route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
            for (let job = jobs.shift(); job; job = jobs.shift()) {
                // Release decoded meshes and texture pixels between jobs. A sheet needs only its own kits.
                await page.goto(blank);
                Object.assign(result, await page.evaluate(async job => {
                    const path = "/scripts/outfit-cards.ts";
                    const { bakeCards } = await import(/* @vite-ignore */ path);
                    return bakeCards(job);
                }, job));
            }
            await painter.close();
        }
        await Promise.all(Array.from({ length: painters }, work));
        return result;
    } finally {
        await page.close();
        await server.close();
    }
}
try {
    const key = () => portraitKey(root, browser.version());
    const before = check ? await key() : undefined;
    const cached = check && !fresh && await stamp.exists() && await stamp.text() === before;
    if (check && !cached) await Bun.write(stamp, "");
    const sheets = await bake(cached);
    for (const [file, sheet] of Object.entries(sheets)) {
        const target = resolve(root, `art/characters/ui/${file}.webp`);
        const bytes = Buffer.from(sheet.slice(sheet.indexOf(",") + 1), "base64");
        if (check) {
            if (!bytes.equals(Buffer.from(await Bun.file(target).bytes()))) {
                throw new Error(`${target} is out of date. Run bun run bake:portraits and review the sheet.`);
            }
            console.info(`Verified ${target}.`);
        } else {
            await Bun.write(target, bytes);
            console.info(`Wrote ${target} (${bytes.length} bytes).`);
        }
    }
    if (before) {
        if (before !== await key()) throw new Error("Portrait inputs or sheets changed during verification. Run the check again.");
        if (cached) console.info("Reused the verified portrait bytes. All inputs and sheets match.");
        else await Bun.write(stamp, before);
    }
} finally {
    await browser.close();
}
