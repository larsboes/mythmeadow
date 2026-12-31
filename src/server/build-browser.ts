import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import typegpu from "unplugin-typegpu/vite";
import { build, createLogger, type PluginOption } from "vite";
import type { BrowserFiles } from "./serve";

const root = resolve(import.meta.dirname, "../..");

/** The page path of the notices for third-party code in the browser build. */
const noticesPath = "/third-party-notices.md";

const shallot = "node_modules/@dylanebert/shallot";

/**
 * Notices for shipped code that Vite's licence report does not list. The report reads one licence file per
 * package, so it misses Vite's own preload helpers, Rolldown's runtime and everything Shallot embeds.
 * `ships` matches the names of the built files that a notice covers, for the files `needsNotice` finds.
 */
const supplements: readonly { title: string; files: readonly string[]; ships?: RegExp; part?: (text: string) => string }[] = [
    { title: "vite (module preload helpers)", files: ["node_modules/vite/LICENSE.md"],
        part: (text) => text.split("\n# Licenses of bundled dependencies")[0]!.replace(/^# Vite core license\n/, "") },
    { title: "rolldown (runtime helpers)", files: ["node_modules/rolldown/LICENSE"] },
    { title: "Bevy (rendering code in Shallot), copyright Bevy contributors", files: [`${shallot}/src/core/rendering/bevy-LICENSE-MIT`] },
    { title: "AgX (tone mapping table in Shallot)", files: [`${shallot}/src/core/rendering/agx-LICENSE-MIT`] },
    { title: "Tony McMapface (tone mapping table in Shallot)", files: [`${shallot}/src/core/rendering/tony-LICENSE-MIT`] },
    { title: "Inter (font in Shallot)", files: [`${shallot}/src/extras/text/Inter-OFL.txt`], ships: /^Inter-.*\.ttf$/ },
    { title: "MikkTSpace (in Shallot's mesh kernel)", files: [`${shallot}/crates/mikktspace/licenses/LICENSE-ZLIB`],
        ships: /^mikktspace\.wasm-/ },
    { title: "meshoptimizer (in Shallot's glTF kernel)", files: [
        `${shallot}/crates/gltf/licenses/LICENSE-meshoptimizer`, `${shallot}/crates/gltf/licenses/LICENSE-meshoptimizer-rs`] },
    { title: "Draco (in Shallot's glTF decoder)", files: [
        `${shallot}/crates/draco/licenses/Draco.txt`, `${shallot}/crates/draco/licenses/Draco-AUTHORS.txt`], ships: /^draco-/ },
    { title: "Basis Universal (in Shallot's texture decoder)", files: [
        `${shallot}/crates/basisu/licenses/NOTICE-basis-universal`, `${shallot}/crates/basisu/licenses/LICENSE-basis-universal`],
        ships: /^basisu-/ },
    { title: "Zstandard (in Shallot's texture decoder)", files: [`${shallot}/crates/basisu/licenses/LICENSE-zstd`] },
    { title: "Box3D (in Shallot's physics kernels)", files: [`${shallot}/LICENSE-BOX3D`], ships: /^kernel(\.shared)?\.wasm-/ },
    { title: "Rust libraries (in Shallot's WebAssembly kernels)", files: ["src/server/notices/rust-physics-kernels.md"],
        ships: /^shallot_audio-.*\.wasm$/ },
];

/** Fonts, sounds, WebAssembly and Shallot's decoders. Vite's licence report never mentions them. */
const needsNotice = /\.(ttf|otf|woff2?|wasm|mp3|ogg|wav)$|\.wasm-|^(draco|basisu)-/;

/** The built files that need a notice and have none. */
export function filesWithoutNotice(paths: Iterable<string>): string[] {
    return [...paths].map(path => path.split("/").pop()!)
        .filter(name => needsNotice.test(name) && !supplements.some(({ ships }) => ships?.test(name)));
}

export function supplementText(): string {
    return supplements.map(({ title, files, part }) => {
        const text = files.map(file => readFileSync(resolve(root, file), "utf8").trim()).join("\n\n");
        return `## ${title}\n\n${(part ? part(text) : text).trim()}\n`;
    }).join("\n");
}

/**
 * The TypeGPU transform compiles Shallot's TypeScript shaders. The 3D view fails at start without it.
 * The dev server and the build share this list.
 */
const browserPlugins = (): PluginOption[] => [typegpu({})];

/** Vite's warnings for an asset that is missing from the source tree: a `new URL(…, import.meta.url)` and a CSS `url()`. */
const unresolvedAsset = /new URL\("([^"]+)", import\.meta\.url\) doesn't exist at build time|(\S+) referenced in \S+ didn't resolve at build time/;

/**
 * Compile the same browser and worker code for both source and standalone starts.
 * Vite keeps a missing asset URL and the browser gets a 404. Fail the build instead.
 * Also fail when a font, sound or decoder would ship without its notice.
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
    const unnoticed = filesWithoutNotice(files.keys());
    if (unnoticed.length > 0) throw new Error(`Add a notice to \`supplements\` for ${unnoticed.join(", ")}.`);
    files.set(noticesPath, `${report.trim()}\n\n${supplementText()}`);
    return files;
}
