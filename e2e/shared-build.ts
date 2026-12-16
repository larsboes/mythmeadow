/**
 * One browser build for a whole Playwright run. Bun only: the Playwright setup runs
 * `bun e2e/shared-build.ts <dir>` once, and each test server reads the files back.
 */
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { BrowserFiles } from "../src/server/serve";

type Entry = { readonly url: string; readonly file: string; readonly text: boolean };

const manifestName = "manifest.json";

/** Write the files under numbered names; the manifest keeps each request URL and its text or byte type. */
export async function writeBrowserFiles(dir: string, files: BrowserFiles) {
    await mkdir(dir, { recursive: true });
    const entries: Entry[] = [];
    for (const [url, contents] of files) {
        const file = `${entries.length}.bin`;
        await Bun.write(join(dir, file), contents);
        entries.push({ url, file, text: typeof contents === "string" });
    }
    await Bun.write(join(dir, manifestName), JSON.stringify(entries));
}

/** A disposable server needs only the requested assets, not every cast mesh in the build. */
export async function readBrowserFiles(dir: string): Promise<Pick<BrowserFiles, "get">> {
    const entries = await Bun.file(join(dir, manifestName)).json() as Entry[];
    const index = new Map(entries.map(entry => [entry.url, entry]));
    const loaded = new Map<string, string | Uint8Array<ArrayBuffer>>();
    return {
        get(url) {
            const entry = index.get(url);
            if (!entry) return undefined;
            if (!loaded.has(url)) {
                const path = join(dir, entry.file);
                loaded.set(url, entry.text ? readFileSync(path, "utf8") : readFileSync(path));
            }
            return loaded.get(url);
        },
    };
}

if (import.meta.main) {
    const [dir, ...extra] = process.argv.slice(2);
    if (!dir || extra.length) throw new Error("Usage: bun e2e/shared-build.ts <output-dir>");
    const { buildBrowser } = await import("../src/server/build-browser");
    const files = await buildBrowser();
    await writeBrowserFiles(dir, files);
    console.info(`Built ${files.size} browser files once for this run.`);
}
