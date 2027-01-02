/**
 * Draw looks as today and as assembled from parts, side by side (#1).
 *
 *   bun run compare:parts [look | pattern]... [--jobs N]
 *
 * Without a name it draws every look that has a part listing. Each row shows today and the parts version: front, back and a
 * running step. Writes `avatar-review/parts-sheets/<look>.webp` and an `index.html` that starts with the largest difference.
 * It draws with the software renderer of the cards and needs no Blender.
 */
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import { browserLaunch } from "../e2e/browser-launch";
import { cast } from "../src/client/render/avatar/avatar-cast";
import { listingFile, patternOf } from "./avatar-parts/committed";
import { buildBatch } from "./build-avatar";
import { startJob } from "./test-job";
import { jobBudget } from "./test-resources";

/** The smallest difference of a color channel, out of 255, that counts as a changed pixel. */
const visible = 24;
const out = join("avatar-review", "parts-sheets");
const { values, positionals } = parseArgs({ args: Bun.argv.slice(2), allowPositionals: true, options: { jobs: { type: "string", default: "2" } } });
const looks: { key: string; pattern: string }[] = [];
for (const study of cast) {
    const pattern = patternOf(study);
    if (positionals.length && !positionals.includes(study.key) && !positionals.includes(pattern)) continue;
    if (await Bun.file(listingFile(study.key)).exists()) looks.push({ key: study.key, pattern });
}
if (!looks.length) throw new Error("No such look has a part listing.");

type Row = { key: string; pattern: string; changed: number; largest: number };
const rows: Row[] = [];

function page(rows: readonly Row[]) {
    const item = (r: Row) => `<figure id="${r.key}"><figcaption><b>${r.key}</b> ${(100 * r.changed).toFixed(2)} % of pixels differ by more than ${visible}/255, at most ${r.largest}</figcaption><img loading="lazy" src="${r.key}.webp"></figure>`;
    return `<!doctype html><meta charset="utf-8"><title>Today and parts</title><style>body{font:15px system-ui;margin:24px;background:#f6f3ea;color:#222}img{max-width:100%}figure{margin:0 0 28px}</style>
<h1>Today and parts</h1><p>Each pair shows today on the left and the parts version on the right: front, back, running. Largest difference first.</p>
${[...rows].sort((a, b) => b.changed - a.changed).map(item).join("\n")}`;
}

startJob("background");
await mkdir(out, { recursive: true });
const server = await createServer({
    root: resolve(import.meta.dirname, ".."), configFile: false, logLevel: "error", worker: { format: "es" }, optimizeDeps: { noDiscovery: true },
    server: { host: "127.0.0.1", port: 0, watch: null },
});
const browser = await chromium.launch(browserLaunch.software);
try {
    await server.listen();
    const origin = server.resolvedUrls!.local[0]!;
    const groups = [...Map.groupBy(looks, look => look.pattern)].map(([key, looks]) => ({ key, looks }));
    await buildBatch(groups, jobBudget(Number(values.jobs)), async ({ looks: wearing }) => {
        // One pair of pages per pattern releases its decoded meshes and images afterwards.
        const open = async (parts: 0 | 1) => {
            const page = await browser.newPage();
            const assembled = new Set<string>();
            page.on("console", message => { const name = /^(\S+): assembled from skinned parts$/.exec(message.text()); if (name) assembled.add(name[1]!); });
            await page.route("**/__sheet*", route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
            await page.goto(new URL(`/__sheet?parts=${parts}`, origin).href);
            return { page, assembled };
        };
        const [today, parts] = await Promise.all([open(0), open(1)]);
        const draw = (view: typeof today, key: string) => view.page.evaluate(async key => {
            const path = "/scripts/avatar-sheet.ts";
            return (await import(/* @vite-ignore */ path)).drawLook(key) as Promise<string[]>;
        }, key);
        for (const { key, pattern } of wearing) {
            const [a, b] = await Promise.all([draw(today, key), draw(parts, key)]);
            if (!parts.assembled.has(key) || today.assembled.size) throw new Error(`${key} was not drawn from its parts`);
            const { row, changed, largest } = await today.page.evaluate(async ([a, b, visible]) => {
                const path = "/scripts/avatar-sheet.ts";
                return (await import(/* @vite-ignore */ path)).compareDrawings(a, b, visible) as Promise<{ row: string; changed: number; largest: number }>;
            }, [a, b, visible] as const);
            await Bun.write(join(out, `${key}.webp`), Buffer.from(row.slice(row.indexOf(",") + 1), "base64"));
            rows.push({ key, pattern, changed, largest });
            console.log(`[${rows.length}/${looks.length}] ${key}: ${(100 * changed).toFixed(2)} % changed, at most ${largest}/255`);
        }
        await Promise.all([today.page.close(), parts.page.close()]);
    });
    await Bun.write(join(out, "index.html"), page(rows));
    await Bun.write(join(out, "summary.json"), JSON.stringify(rows, null, 2));
    console.log(`Open ${resolve(out, "index.html")}`);
} finally {
    await browser.close();
    await server.close();
}
