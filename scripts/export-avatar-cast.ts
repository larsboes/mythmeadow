/**
 * Run every Blender export that the modular garments of these patterns need (#1).
 *
 *   bun scripts/export-avatar-cast.ts [pattern]... [--jobs N] [--plan]
 *
 * Without a pattern it covers the whole cast. Per pattern it exports today's look, the neutral figure, and the cut on the
 * body of its owner and of every wearer. It also exports each look that wears the pattern, for its part listing.
 * A finished export in `avatar-review/parts/` is kept, so a stopped run continues. scripts/export-avatar-parts.ts does
 * each export. Its comparison with today's mesh may fail by paint drift, which scripts/build-avatar-garments.ts judges.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { exportsFor, patterns } from "./avatar-parts/committed";
import { buildBatch } from "./build-avatar";
import { startJob } from "./test-job";
import { jobBudget } from "./test-resources";

const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2), allowPositionals: true,
    options: { jobs: { type: "string", default: "3" }, plan: { type: "boolean", default: false } },
});
const unknown = positionals.filter(name => !patterns().includes(name));
if (unknown.length) throw new Error(`Unknown pattern: ${unknown.join(", ")}. Choose from ${patterns().join(", ")}.`);
const wanted = (positionals.length ? positionals : patterns()).flatMap(exportsFor);
const done = (dir: string) => Bun.file(join("avatar-review", "parts", dir, "done")).exists();
const open = [];
for (const row of wanted) if (!await done(row.dir)) open.push({ ...row, key: row.dir });
console.log(`${wanted.length} exports, ${wanted.length - open.length} finished, ${open.length} to run.`);
if (values.plan) process.exit();
startJob("background");
await mkdir(join("avatar-review", "parts", "logs"), { recursive: true });
let finished = 0;
await buildBatch(open, jobBudget(Number(values.jobs)), async ({ dir, args }) => {
    const started = performance.now();
    const child = Bun.spawn([process.execPath, "scripts/export-avatar-parts.ts", ...args], { stdout: "pipe", stderr: "pipe" });
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    await Bun.write(join("avatar-review", "parts", "logs", `${dir}.log`), out + err);
    const compared = /pieces differ at rest/.test(err);
    if (code && !compared) throw new Error(err.trim().split("\n").slice(-4).join("\n"));
    await Bun.write(join("avatar-review", "parts", dir, "done"), "");
    console.log(`[${++finished}/${open.length}] ${dir} ${((performance.now() - started) / 1000).toFixed(0)}s${compared ? " · differs from today" : ""}`);
});
