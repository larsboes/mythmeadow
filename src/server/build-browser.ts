import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";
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

/** Compile the same browser and worker code for both source and standalone starts. */
export async function buildBrowser(): Promise<BrowserFiles> {
    const bundle = await build({
        root,
        configFile: false,
        plugins: [meshBundle()],
        worker: { format: "es", plugins: () => [meshBundle()] },
        build: { write: false, target: "es2022", license: { fileName: noticesPath.slice(1) } },
        logLevel: "error",
    });
    if (!("output" in bundle)) throw new Error("Expected one browser build.");
    const files = new Map(bundle.output.map(file => [`/${file.fileName}`,
        file.type === "chunk" ? file.code : typeof file.source === "string" ? file.source : new Uint8Array(file.source),
    ]));
    const report = files.get(noticesPath);
    if (typeof report !== "string") throw new Error("Expected Vite's licence report.");
    files.set(noticesPath, `${report.trim()}\n\n${supplementText()}`);
    return files;
}
