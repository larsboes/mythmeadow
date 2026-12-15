/**
 * Render the fitted chooser portraits and Mira’s lookbook cards from the selectable cuts.
 * The chooser reads this sheet so it does not download each look's mesh and detail image before play.
 * Run after `bun run build:avatar` changes a mesh. `--check` fails if the stored sheet is out of date.
 *
 *   bun run bake:portraits [--check]
 */
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "..");
const check = process.argv.includes("--check");
if (process.argv.slice(2).some(arg => arg !== "--check")) throw new Error("Usage: bun run bake:portraits [--check]");

// The dev server enables the whole Blender cast unless VITE_AVATAR_STUDY narrows it.
delete process.env.VITE_AVATAR_STUDY;
const server = await createServer({
    root, configFile: false, logLevel: "error", worker: { format: "es" }, optimizeDeps: { noDiscovery: true },
    server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const browser = await chromium.launch();
try {
    const page = await browser.newPage();
    await page.goto(server.resolvedUrls!.local[0]!);
    const sheets = await page.evaluate(async () => {
        const portraits = "/src/client/render/avatar/avatar-portraits.ts";
        const castModule = "/src/client/render/avatar/avatar-cast.ts";
        const { fittedPortraitCell: [width, height], renderFittedPortrait } = await import(/* @vite-ignore */ portraits);
        const { cast } = await import(/* @vite-ignore */ castModule);
        const canvas = document.createElement("canvas");
        canvas.width = width * cast.length;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        for (const [index, study] of cast.entries()) {
            const cell = document.createElement("canvas");
            cell.width = width;
            cell.height = height;
            await renderFittedPortrait(cell.getContext("2d", { willReadFrequently: true })!, study.key);
            ctx.drawImage(cell, index * width, 0);
        }
        const lookbook = "/src/client/views/lookbook.ts";
        const charactersModule = "/src/domain/characters.ts";
        const signatures = "/src/client/render/avatar/avatar-signatures.ts";
        const { cardLook, outfits } = await import(/* @vite-ignore */ lookbook);
        const { characters } = await import(/* @vite-ignore */ charactersModule);
        const { signatureFor } = await import(/* @vite-ignore */ signatures);
        const mira = characters.findIndex(({ name }: { name: string }) => name === "Mira");
        const cards = document.createElement("canvas");
        cards.width = 198 * outfits.length;
        cards.height = 232;
        for (const [index, outfit] of outfits.entries()) {
            const cell = document.createElement("canvas");
            cell.width = 198;
            cell.height = cards.height;
            const key = signatureFor(mira, cardLook(mira, outfit));
            await renderFittedPortrait(cell.getContext("2d", { willReadFrequently: true })!, key, true);
            cards.getContext("2d")!.drawImage(cell, index * cell.width, 0);
        }
        return { "fitted-portraits": canvas.toDataURL("image/webp", .9), "mira-cards": cards.toDataURL("image/webp", .9) };
    });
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
    await server.close();
}
