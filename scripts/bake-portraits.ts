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

const root = resolve(import.meta.dirname, "..");
const { values: { check, fresh } } = parseArgs({ args: process.argv.slice(2), options: {
    check: { type: "boolean" }, fresh: { type: "boolean" },
} });
if (fresh && !check) throw new Error("Use --fresh with --check.");
const stamp = Bun.file(resolve(root, "test-results/verified-portraits.txt"));

startJob("background");
const browser = await chromium.launch(browserLaunch.software);
async function bake(fitted: boolean, cached = false): Promise<Record<string, string>> {
    // Bake illustrated overlays separately so a fitted match never replaces its fallback.
    const server = await createServer({
        root, configFile: false, logLevel: "error", worker: { format: "es" }, optimizeDeps: { noDiscovery: true },
        define: { "import.meta.env.VITE_AVATAR_STUDY": JSON.stringify(fitted ? "cast" : "off") },
        server: { host: "127.0.0.1", port: 0 },
    });
    const page = await browser.newPage();
    try {
        await server.listen();
        const url = new URL(server.resolvedUrls!.local[0]!);
        if (check && fitted) {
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
        await page.route(blank, route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
        // Release decoded meshes and texture pixels between wearers. A sheet needs only its own kits.
        const result: Record<string, string> = {};
        for (const wearer of ["", ...fitted ? characters.map(row => row.name) : []]) {
            await page.goto(blank);
            const images = await page.evaluate(async ({ fitted, wearer }) => {
                const path = "/scripts/outfit-cards.ts";
                const { bakeCards } = await import(/* @vite-ignore */ path);
                return bakeCards(fitted, wearer);
            }, { fitted, wearer });
            Object.assign(result, images);
        }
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
    const sheets = { ...await bake(true, cached), ...cached ? {} : await bake(false) };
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
