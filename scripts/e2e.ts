/**
 * Run the Playwright suite in two phases: functional tests on parallel workers, then the
 * first-play timing budgets alone, so no other worker loads the CPU while they measure.
 * Arguments pass through. `--project`, `--workers` and interactive modes run as given in one phase.
 */
import { join } from "node:path";
import { buildShared, sharedBuildVariable } from "../e2e/global-setup";

/** Three workers measured 4.3 and 4.5 min for the functional suite against 10.1 min serially (2026-12-16). */
export const functionalWorkers = 3;
const single = /^--(project|workers|ui|debug|list|headed|last-failed)\b|^-j\b/;

/** Split `--output` so each phase keeps its own traces; Playwright clears its output folder on start. */
export function phases(args: readonly string[]): string[][] {
    if (args.some(arg => single.test(arg))) return [[...args]];
    const rest: string[] = [];
    let output = "test-results";
    for (let i = 0; i < args.length; i++) {
        const arg = args[i]!;
        if (arg === "--output") output = args[++i] ?? output;
        else if (arg.startsWith("--output=")) output = arg.slice("--output=".length);
        else rest.push(arg);
    }
    return [
        [...rest, "--project", "functional", "--workers", String(functionalWorkers), "--output", join(output, "functional")],
        [...rest, "--project", "first-play", "--workers", "1", "--output", join(output, "first-play")],
    ];
}

if (import.meta.main) {
    let failed = false;
    const runs = phases(process.argv.slice(2));
    // Both phases reuse one browser build; a single invocation builds in its own Playwright setup.
    const shared = runs.length > 1 && !process.env[sharedBuildVariable] ? await buildShared() : undefined;
    const env = shared ? { ...process.env, [sharedBuildVariable]: shared.dir } : process.env;
    try {
        for (const args of runs) {
            // A filter that matches no test in one phase is not a failure of that phase.
            const run = Bun.spawn(["bun", "x", "--bun", "--no-install", "playwright", "test", "--pass-with-no-tests", ...args],
                { env, stdout: "inherit", stderr: "inherit" });
            if (await run.exited !== 0) failed = true;
        }
    } finally {
        await shared?.remove();
    }
    process.exit(failed ? 1 : 0);
}
