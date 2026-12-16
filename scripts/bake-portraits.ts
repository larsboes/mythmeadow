/**
 * Render chooser portraits, outfits, hairstyles and item pictures.
 * The editor loads these sheets instead of downloading each mesh and detail image before play.
 * Run after a mesh or preset changes. `--check` fails if a stored sheet is out of date.
 *
 *   bun run bake:portraits [--check]
 */
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { createServer } from "vite";
import { characters } from "../src/domain/characters";

const root = resolve(import.meta.dirname, "..");
const check = process.argv.includes("--check");
if (process.argv.slice(2).some(arg => arg !== "--check")) throw new Error("Usage: bun run bake:portraits [--check]");

const browser = await chromium.launch();
async function bake(fitted: boolean): Promise<Record<string, string>> {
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
        }
        await page.goto(url.href);
        if (check && fitted) {
            await page.waitForFunction(() => {
                const cards = document.querySelectorAll(".lookbook .edits .cut-art");
                const rack = document.querySelectorAll(".hangers .cut-art");
                return cards.length && rack.length && [...cards, ...rack].every(card =>
                    getComputedStyle(card).backgroundImage.includes("studio-cards-mira.webp?retry="));
            }, undefined, { timeout: 8_000 });
            console.info("Verified outfit cards and hangers after a failed sheet request.");
        }
        // Release decoded meshes and texture pixels between wearers. A sheet needs only its own kits.
        const result: Record<string, string> = {};
        for (const wearer of ["", ...fitted ? characters.map(row => row.name) : []]) {
            if (wearer) await page.reload();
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
    const sheets = { ...await bake(true), ...await bake(false) };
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
} finally {
    await browser.close();
}
