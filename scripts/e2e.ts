/**
 * Run the Playwright suite in phases: functional tests on parallel workers, then the tests tagged `@crowd`
 * and the first-play timing budgets, each alone, so no other worker shares the CPU with them.
 * Arguments pass through. `--project`, `--workers` and interactive modes run as given in one phase.
 */
import { join } from "node:path";
import type { JSONReport, JSONReportSuite } from "@playwright/test/reporter";
import { buildShared, sharedBuildVariable } from "../e2e/global-setup";
import { niceIncrement, startJob, type JobKind } from "./test-job";
import { testEnv, testResources } from "./test-resources";

const resources = testResources();
export const functionalWorkers = resources.browsers;
const single = /^--(project|workers|ui|debug|list|headed|last-failed|help|version)\b|^-[jhv]\b/;
const playwright = ["bun", "x", "--bun", "--no-install", "playwright", "test"];

/** Let Playwright evaluate file and title filters before we build. Nested describe blocks have their own suites. */
function selectedProjects(args: readonly string[]) {
    const env = { ...process.env };
    delete env.PLAYWRIGHT_JSON_OUTPUT_FILE;
    delete env.PLAYWRIGHT_JSON_OUTPUT_NAME;
    // Extra reporters can write to stdout or overwrite a report during discovery.
    const filters = args.filter((arg, i) => !/^--(?:add-)?reporter(?:=|$)/.test(arg)
        && args[i - 1] !== "--add-reporter" && args[i - 1] !== "--reporter");
    const run = Bun.spawnSync([...playwright, ...filters, "--list", "--reporter=json"], { env, stderr: "inherit" });
    if (!run.stdout.length) throw new Error("Playwright did not return a test list.");
    const report: JSONReport = JSON.parse(run.stdout.toString());
    if (!run.success) throw new Error(report.errors.map(error => error.message).join("\n") || "Playwright discovery failed.");
    const names = new Set<string>();
    function visit(suite: JSONReportSuite) {
        for (const spec of suite.specs) for (const test of spec.tests) names.add(test.projectName);
        suite.suites?.forEach(visit);
    }
    report.suites.forEach(visit);
    return names;
}

/** Split `--output` so each phase keeps its own traces; Playwright clears its output folder on start. */
export function phases(args: readonly string[], discover = selectedProjects): string[][] {
    if (args.some(arg => single.test(arg))) return [[...args]];
    const rest: string[] = [];
    let output = "test-results";
    for (let i = 0; i < args.length; i++) {
        const arg = args[i]!;
        if (arg === "--output") output = args[++i] ?? output;
        else if (arg.startsWith("--output=")) output = arg.slice("--output=".length);
        else rest.push(arg);
    }
    const selected = rest.length ? discover(rest) : undefined;
    const runs: string[][] = [];
    for (const [project, workers] of [["functional", functionalWorkers], ["crowd", 1], ["first-play", 1]] as const) {
        if (selected && !selected.has(project)) continue;
        runs.push([...rest, "--project", project, "--workers", String(workers), "--output", join(output, project)]);
    }
    if (!runs.length && !rest.includes("--pass-with-no-tests")) throw new Error("No tests found in any browser project.");
    return runs;
}

/**
 * The slot a Playwright invocation needs. The functional project shares the host with one other background job.
 * An invocation that may include the first-play budgets takes every slot.
 */
export function phaseKind(args: readonly string[]): JobKind {
    const projects = args.flatMap((arg, i) => arg === "--project" ? [args[i + 1]] : arg.startsWith("--project=") ? [arg.slice(10)] : []);
    return projects.length && projects.every(project => project === "functional") ? "background" : "timing";
}

if (import.meta.main) {
    let failed = false;
    let runs: string[][];
    try {
        runs = phases(process.argv.slice(2));
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exit(1);
    }
    // Both phases reuse one browser build; a single invocation builds in its own Playwright setup.
    const inspect = process.argv.some(arg => ["--list", "--help", "--version", "-h", "-v"].includes(arg));
    const env = testEnv(resources);
    const shared = runs.length > 1 && !env[sharedBuildVariable] ? await buildShared(env) : undefined;
    if (shared) env[sharedBuildVariable] = shared.dir;
    try {
        for (const args of runs) {
            // Each phase takes its own slot, so a first-play sample never shares the host.
            // Never nice this process: a first-play child would inherit the lower priority.
            const kind = phaseKind(args);
            const job = inspect ? undefined : startJob(kind, { nice: false });
            const increment = kind === "background" ? niceIncrement(resources.profile) : 0;
            const prefix = increment ? ["/usr/bin/nice", "-n", String(increment)] : [];
            const run = Bun.spawn([...prefix, ...playwright, ...args],
                { env: { ...env, MYTHMEADOW_JOB_LOCK: process.env.MYTHMEADOW_JOB_LOCK }, stdout: "inherit", stderr: "inherit" });
            if (await run.exited !== 0) failed = true;
            job?.release();
        }
    } finally {
        await shared?.remove();
    }
    process.exit(failed ? 1 : 0);
}
