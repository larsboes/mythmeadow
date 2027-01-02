import { createHash } from "node:crypto";
import { resolve } from "node:path";

// Include dynamic imports, projection textures, mesh bytes and outputs. A missing sheet must invalidate a hit.
const inputs = [
    "art/**/*", "src/{client,domain,game}/**/*", "src/*.ts",
    "scripts/{bake-portraits,portrait-cache,outfit-cards}.ts", "index.html", "package.json", "tsconfig.json", "bun.lock",
];

/** Fingerprint the working tree, not the index. Do not retain decoded pixels or raw file data. */
export async function portraitKey(root: string, browser: string) {
    const files = inputs.flatMap(pattern => [...new Bun.Glob(pattern).scanSync({ cwd: root, onlyFiles: true })]);
    const hash = createHash("sha256").update(JSON.stringify([browser, Bun.version, process.platform, process.arch]));
    for (const file of files.sort()) hash.update(`\0${file}\0`).update(await Bun.file(resolve(root, file)).bytes());
    return hash.digest("hex").slice(0, 16);
}
