import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { changedPaths, defaultBase, prose } from "./changes";
import { startJob } from "./test-job";
import { testEnv, testResources, usageLabel } from "./test-resources";

/** Bun follows imports, not arbitrary disk reads. Never trust its graph for removals or global inputs. */
export function quickPlan(paths: readonly string[], base: string, exists = existsSync): string[][] {
    if (!paths.length) return [];
    const code = paths.filter(path => !prose.test(path));
    const rules = ["src/tests/repo-rules.test.ts"];
    if (paths.some(path => path.startsWith("docs/checks/"))) rules.push("src/tests/incremental-tools.test.ts");
    if (!code.length) return [rules];
    if (code.some(path => !exists(path) || !/^(src|scripts|e2e)\/.*\.ts$/.test(path))) return [[]];
    return [[`--changed=${base}`], ...(paths.length === code.length ? [] : [rules])];
}

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        quick: { type: "boolean" }, since: { type: "string" }, plan: { type: "boolean" },
    } });
    if (values.since && !values.quick) throw new Error("Use bun run quick --since <ref> for affected tests.");
    const resources = testResources();
    const { units, profile } = resources;
    if (!values.plan) startJob("background");
    const env = testEnv(resources);
    const commands: string[][] = [];
    let tests: string[][] = [[]];
    if (values.quick) {
        const base = values.since ?? defaultBase();
        const paths = changedPaths(base);
        console.info(`${paths.length} paths changed since ${base}. Quick feedback only; use doctor for verification.`);
        tests = quickPlan(paths, base);
    } else {
        for (const name of ["typecheck", "lint", "lint:py"]) commands.push(["run", name]);
    }
    for (const filters of tests) {
        commands.push(["test", `--parallel=${units}`, "--timeout", "30000", "--timings=test-results/bun-timings.json",
            "--update-timings", ...filters]);
    }
    for (const command of commands) {
        console.info(`[${profile}] bun ${command.join(" ")}`);
        if (values.plan) continue;
        const start = performance.now();
        const child = Bun.spawn([process.execPath, ...command], { env, stdout: "inherit", stderr: "inherit" });
        const status = await child.exited;
        console.info(`${command[0] === "run" ? command[1] : command[0]} · ${((performance.now() - start) / 1000).toFixed(2)} s${usageLabel(child.resourceUsage())}`);
        if (status !== 0) process.exit(status || 1);
    }
}
