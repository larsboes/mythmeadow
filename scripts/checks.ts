import { parseArgs } from "node:util";
import { defaultBase } from "./changes";
import { checkpoint } from "./checkpoint";
import { quickPlan } from "./quick-plan";
import { startJob } from "./test-job";
import { testEnv, testResources, usageLabel } from "./test-resources";

export function scanCommand(file: string) {
    // Gitleaks dir takes one target. Multiple positional paths can scan the entire working directory.
    return ["gitleaks", "dir", "--redact=100", "--no-banner", `./${file}`];
}

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        quick: { type: "boolean" }, scan: { type: "boolean" }, fresh: { type: "boolean" },
        since: { type: "string" }, plan: { type: "boolean" },
    } });
    if (values.quick && values.scan) throw new Error("Run quick and scan:changed separately.");
    const mode = values.quick ? "quick" : values.scan ? "scan" : undefined;
    if (!mode && (values.since || values.fresh)) throw new Error("Use bun run quick or bun run scan:changed with --since or --fresh.");
    const resources = testResources();
    if (!values.plan) startJob("background");
    const env = testEnv(resources);
    const workers = mode ? 1 : resources.units;
    const unit = ["bun", "test", `--parallel=${workers}`, "--timeout", "30000", "--timings=test-results/bun-timings.json", "--update-timings"];
    const commands: string[][] = [];
    const base = values.since ?? (mode ? defaultBase() : undefined);
    const stamp = mode && base !== undefined ? await checkpoint(base, mode, Boolean(values.fresh)) : undefined;
    if (stamp) {
        console.info(`${stamp.count} paths differ from ${base}; ${stamp.paths.length} to consider. Local feedback only.`);
        if (values.scan) {
            for (const file of stamp.regular) commands.push(scanCommand(file));
            console.info(`${commands.length} changed files to scan. Deleted files, links and reversions to the base are excluded.`);
        } else {
            const { tests, deferred } = quickPlan(stamp.paths);
            if (deferred.length) {
                console.warn(`Deferred to integration: ${deferred.join(", ")}. Review bun run doctor --plan. No automatic full suite.`);
            }
            if (tests.length) commands.push([...unit, ...tests.map(file => `./${file}`)]);
        }
        if (!commands.length) console.info("No local checks selected. No tests or scans ran.");
    } else {
        for (const name of ["typecheck", "lint", "lint:py"]) commands.push(["bun", "run", name]);
        commands.push(unit);
    }
    for (const command of commands) {
        console.info(`[${resources.profile}] ${command.join(" ")}`);
        if (values.plan) continue;
        const start = performance.now();
        const [program, ...args] = command;
        const child = Bun.spawn([program === "bun" ? process.execPath : program!, ...args], { env, stdout: "inherit", stderr: "inherit" });
        const status = await child.exited;
        const label = program === "bun" ? (args[0] === "run" ? args[1] : "test") : program;
        console.info(`${label} · ${((performance.now() - start) / 1000).toFixed(2)} s${usageLabel(child.resourceUsage())}`);
        if (status !== 0) process.exit(status || 1);
    }
    if (values.plan) console.info("Plan only. No checks ran.");
    else if (commands.length) await stamp?.save();
}
