import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import typegpu from "unplugin-typegpu/vite";
import { build, createLogger, type PluginOption } from "vite";
import { meshBundle } from "./mesh-bundle";
import type { BrowserFiles } from "./serve";

const root = resolve(import.meta.dirname, "../..");

/** The page path of the notices for third-party code in the browser build. */
export const noticesPath = "/third-party-notices.md";

/**
 * Notices for shipped code that Vite's licence report does not list: Vite's own preload helpers,
 * Rolldown's runtime, Box3D inside Shallot's physics, and the Rust libraries in its kernels.
 */
const supplements: readonly { title: string; file: string; part?: (text: string) => string }[] = [
    { title: "vite (module preload helpers)", file: "node_modules/vite/LICENSE.md",
        part: (text) => text.split("\n# Licenses of bundled dependencies")[0]!.replace(/^# Vite core license\n/, "") },
    { title: "rolldown (runtime helpers)", file: "node_modules/rolldown/LICENSE" },
    { title: "Box3D (in Shallot's physics kernels)", file: "node_modules/@dylanebert/shallot/LICENSE-BOX3D" },
    { title: "Rust libraries (in Shallot's physics kernels)", file: "src/server/notices/rust-physics-kernels.md" },
];

function supplementText() {
    return supplements.map(({ title, file, part }) => {
        const text = readFileSync(resolve(root, file), "utf8");
        return `## ${title}\n\n${(part ? part(text) : text).trim()}\n`;
    }).join("\n");
}

/**
 * The TypeGPU transform compiles Shallot's TypeScript shaders. The 3D view fails at start without it.
 * The dev server and the build share this list.
 */
export const browserPlugins = (): PluginOption[] => [typegpu({}), meshBundle()];

/** Vite's warnings for an asset that is missing from the source tree: a `new URL(…, import.meta.url)` and a CSS `url()`. */
const unresolvedAsset = /new URL\("([^"]+)", import\.meta\.url\) doesn't exist at build time|(\S+) referenced in \S+ didn't resolve at build time/;

/**
 * Compile the same browser and worker code for both source and standalone starts.
 * Vite keeps a missing asset URL and the browser gets a 404. Fail the build instead.
 */
export async function buildBrowser(): Promise<BrowserFiles> {
    const missing = new Set<string>();
    const logger = createLogger("error");
    const warnOnce = logger.warnOnce.bind(logger);
    logger.warnOnce = (message, options) => {
        const match = unresolvedAsset.exec(message);
        const asset = match?.[1] ?? match?.[2];
        if (asset) missing.add(asset);
        else warnOnce(message, options);
    };
    const bundle = await build({
        root,
        configFile: false,
        plugins: browserPlugins(),
        worker: { format: "es", plugins: () => browserPlugins() },
        build: { write: false, target: "es2022", license: { fileName: noticesPath.slice(1) } },
        customLogger: logger,
        logLevel: "error",
    });
    if (missing.size > 0) {
        const sample = [...missing].slice(0, 5).join(", ");
        throw new Error(`The browser build is missing ${missing.size} assets, for example ${sample}.`);
    }
    if (!("output" in bundle)) throw new Error("Expected one browser build.");
    const files = new Map(bundle.output.map(file => [`/${file.fileName}`,
        file.type === "chunk" ? file.code : typeof file.source === "string" ? file.source : new Uint8Array(file.source),
    ]));
    const report = files.get(noticesPath);
    if (typeof report !== "string") throw new Error("Expected Vite's licence report.");
    files.set(noticesPath, `${report.trim()}\n\n${supplementText()}`);
    return files;
}
