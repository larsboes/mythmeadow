/**
 * One browser build for a whole Playwright run. Bun only: the Playwright setup runs
 * `bun e2e/shared-build.ts <dir>` once, and each test server reads the files back.
 */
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

/** Read the files that `writeBrowserFiles` wrote, with the same URLs and types as the build. */
export async function readBrowserFiles(dir: string): Promise<BrowserFiles> {
    const entries = await Bun.file(join(dir, manifestName)).json() as Entry[];
    return new Map(await Promise.all(entries.map(async ({ url, file, text }) => {
        const source = Bun.file(join(dir, file));
        return [url, text ? await source.text() : await source.bytes()] as const;
    })));
}

if (import.meta.main) {
    const [dir, ...extra] = process.argv.slice(2);
    if (!dir || extra.length) throw new Error("Usage: bun e2e/shared-build.ts <output-dir>");
    const { buildBrowser } = await import("../src/server/build-browser");
    const files = await buildBrowser();
    await writeBrowserFiles(dir, files);
    console.info(`Built ${files.size} browser files once for this run.`);
}
