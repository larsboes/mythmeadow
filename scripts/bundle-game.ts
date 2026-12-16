import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startJob } from "./test-job";
import { buildBrowser } from "../src/server/build-browser";

import { parseArgs } from "node:util";

const usage = "Usage: bun run bundle [--target bun-linux-x64] [output-file]";
const { values, positionals } = parseArgs({ args: Bun.argv.slice(2), allowPositionals: true,
    options: { target: { type: "string" } } });
const [output = "dist/mythmeadow", ...extra] = positionals;
if (extra.length) throw new Error(usage);
// Bun cross-compiles: one machine builds every release platform (see docs/releases.md).
const target = values.target ? ["--target", values.target] : [];
const out = resolve(output);
startJob("background");
const stage = await mkdtemp(join(tmpdir(), "mythmeadow-bundle-"));
try {
    const files = await buildBrowser();
    const imports: string[] = [], entries: string[] = [];
    for (const [url, contents] of files) {
        const name = `asset${imports.length}`;
        // Keep the request URL in the map, never as a local build path.
        const path = `${name}.bin`;
        await Bun.write(join(stage, path), contents);
        imports.push(`import ${name} from ${JSON.stringify(`./${path}`)} with { type: "file" };`);
        entries.push(`[${JSON.stringify(url)}, await Bun.file(${name}).bytes()]`);
    }
    const server = fileURLToPath(new URL("../src/server/serve.ts", import.meta.url));
    const entry = join(stage, "start.ts");
    await Bun.write(entry, [
        `import { serveMythmeadow } from ${JSON.stringify(server)};`,
        ...imports,
        `await serveMythmeadow(new Map([${entries.join(",\n")}]));`,
    ].join("\n"));
    await mkdir(dirname(out), { recursive: true });
    const compile = Bun.spawn([process.execPath, "build", "--compile", "--no-compile-autoload-dotenv",
        "--no-compile-autoload-bunfig", ...target, "--outfile", out, entry], { cwd: stage, stdout: "inherit", stderr: "inherit" });
    const status = await compile.exited;
    if (status) throw new Error(`Bundle compiler exited with ${status}`);
    console.log(`Bundled ${files.size} browser files for ${values.target ?? `${process.platform}/${process.arch}`}: ${out}`);
} finally {
    await rm(stage, { recursive: true, force: true });
}
