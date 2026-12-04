import { resolve } from "node:path";
import { build } from "vite";
import type { BrowserFiles } from "./serve";

/** Compile the same browser and worker code for both source and standalone starts. */
export async function buildBrowser(): Promise<BrowserFiles> {
    const bundle = await build({
        root: resolve(import.meta.dirname, "../.."),
        configFile: false,
        worker: { format: "es" },
        build: { write: false, target: "es2022" },
        logLevel: "error",
    });
    if (!("output" in bundle)) throw new Error("Expected one browser build.");
    return new Map(bundle.output.map(file => [`/${file.fileName}`,
        file.type === "chunk" ? file.code : typeof file.source === "string" ? file.source : new Uint8Array(file.source),
    ]));
}
