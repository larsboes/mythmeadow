/** Prune local review output. Keep the newest runs of each kind and anything another session may still write. */
import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

/** Folders written in the last hour can belong to a running build, review or test in another session. */
export const activeMs = 60 * 60 * 1000;
const roots = ["avatar-review", "test-results"];

type Run = { path: string; kind: string; modified: number };

const dayMs = 24 * 60 * 60 * 1000;

/**
 * Runs to delete: all but the newest `keep` of each kind (the name before the random suffix), and
 * every run older than `days`, so one-off reviews expire too. Never a run touched in the last hour.
 */
export function prunable(runs: readonly Run[], keep: number, now: number, days = Infinity) {
    const kinds = Map.groupBy(runs, run => run.kind);
    return [...kinds.values()].flatMap(group => group.toSorted((a, b) => b.modified - a.modified)
        .filter((run, rank) => rank >= keep || now - run.modified > days * dayMs))
        .filter(run => now - run.modified > activeMs);
}

async function runs() {
    const found: Run[] = [];
    for (const root of roots) {
        const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
        for (const entry of entries.filter(entry => entry.isDirectory())) {
            const path = join(root, entry.name);
            found.push({ path, kind: `${root}/${entry.name.replace(/-[A-Za-z0-9]{6}$/, "")}`, modified: (await stat(path)).mtimeMs });
        }
    }
    return found;
}

async function size(path: string) {
    const du = Bun.spawnSync(["du", "-sk", path]);
    return du.success ? Number(du.stdout.toString().split("\t")[0]) * 1024 : 0;
}

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        keep: { type: "string", default: "2" }, days: { type: "string", default: "7" }, dry: { type: "boolean" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.info(["Usage: bun run clean:review [--keep N] [--days D] [--dry]",
            `Delete all but the newest N runs of each kind under ${roots.join(" and ")} (default 2),`,
            "and every run older than D days (default 7).",
            "Runs changed in the last hour stay, because another session may still write them.",
            "--dry lists the runs without deleting them."].join("\n"));
        process.exit(0);
    }
    const keep = Number(values.keep);
    const days = Number(values.days);
    if (!Number.isInteger(keep) || keep < 0) throw new Error("--keep must be a whole number");
    if (!(days >= 0)) throw new Error("--days must be zero or more");
    const doomed = prunable(await runs(), keep, Date.now(), days);
    let freed = 0;
    for (const run of doomed) {
        freed += await size(run.path);
        if (!values.dry) await rm(run.path, { recursive: true, force: true });
    }
    console.info(`${values.dry ? "Would delete" : "Deleted"} ${doomed.length} runs, ${(freed / 2 ** 30).toFixed(1)} GiB.`);
}
