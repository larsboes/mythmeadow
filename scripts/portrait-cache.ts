import { resolve } from "node:path";
import { digestFiles } from "./avatar-inputs";

// Include dynamic imports, projection textures, mesh bytes and outputs. A missing sheet must invalidate a hit.
const inputs = [
    "art/**/*", "src/{client,domain,game}/**/*", "src/*.ts", "patches/**/*",
    "scripts/{bake-portraits,portrait-cache,outfit-cards,avatar-inputs}.ts", "index.html", "package.json", "tsconfig.json", "bun.lock",
];

/** Fingerprint the working tree, not the index. Do not retain decoded pixels or raw file data. */
export async function portraitKey(root: string, browser: string) {
    const files = inputs.flatMap(pattern => [...new Bun.Glob(pattern).scanSync({ cwd: root, onlyFiles: true })]);
    return digestFiles(files.sort().map(file => resolve(root, file)),
        JSON.stringify([browser, Bun.version, process.platform, process.arch]));
}
