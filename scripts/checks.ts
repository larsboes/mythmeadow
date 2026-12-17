import { parseArgs } from "node:util";
import { defaultBase } from "./changes";
import { checkpoint } from "./checkpoint";
import { quickPlan } from "./quick-plan";
import { startJob } from "./test-job";
import { runStage, testEnv, testResources, usageLabel } from "./test-resources";

/** The stages of `bun run check`, for developers and CI alike. `local` stages need tools that the CI runner does not install. */
const stages: readonly { script: string; local?: true }[] = [
    { script: "typecheck" }, { script: "lint" }, { script: "lint:py", local: true },
];

/**
 * Every command of a full check. CI skips the local stages and runs the unit suite in one process:
 * parallel workers were slower on its runner (see docs/development.md#tests).
 */
export function checkCommands(workers: number, ci: boolean): string[][] {
    const unit = ["bun", "test", ...(ci ? [] : [`--parallel=${workers}`]), "--timeout", "30000",
        "--timings=test-results/bun-timings.json", "--update-timings"];
    return [...stages.filter(stage => !(ci && stage.local)).map(stage => ["bun", "run", stage.script]), unit];
}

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
    const ci = Boolean(process.env.CI);
    const full = checkCommands(mode ? 1 : resources.units, !mode && ci);
    const unit = full.at(-1)!;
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
        commands.push(...full);
    }
    for (const command of commands) {
        console.info(`[${resources.profile}] ${command.join(" ")}`);
        if (values.plan) continue;
        const [program, ...args] = command;
        const { status, ms, usage } = await runStage([program === "bun" ? process.execPath : program!, ...args], env);
        const label = program === "bun" ? (args[0] === "run" ? args[1] : "test") : program;
        console.info(`${label} · ${(ms / 1000).toFixed(2)} s${usageLabel(usage)}`);
        if (status !== 0) process.exit(status || 1);
    }
    if (values.plan) console.info("Plan only. No checks ran.");
    else if (commands.length) await stamp?.save();
}
