/** Run existing gates in sequence. Never regenerate stale art or turn a failed check into a warning. */
import { mkdtemp, mkdir } from "node:fs/promises";
import { availableParallelism, loadavg } from "node:os";
import { parseArgs } from "node:util";
import { scripts } from "../package.json";
import { cast } from "../src/client/render/avatar/avatar-cast";
import { rebuiltSince } from "./avatar-inputs";
import { avatarJobs } from "./build-avatar";
import { matchingChecks } from "./status";

type Script = keyof typeof scripts;
type Gate = readonly [Script, ...string[]];

/**
 * Rough minutes per gate script. Doctor runs cheap gates first, so that a failure shows before the long ones.
 * From the `bun run doctor --changed` log of 2026-12-16 (367 paths): `check` under 1, `test:e2e` about 9,
 * `build:avatar --check` about 55 for 253 looks on one Blender job. The other values are estimates.
 */
export const stageMinutes: Readonly<Partial<Record<Script, number>>> = {
    check: 1, "bake:portraits": 2, "test:avatar-tools": 2, shot: 3, "test:e2e": 9, "build:avatar": 55,
};
/** A gate script without an entry in `stageMinutes` runs after the known short gates and before the long ones. */
const unknownMinutes = 10;

/** Stable sort by `stageMinutes`. Gates with the same cost keep their planned order. */
export function byCost<T extends readonly [string, ...string[]]>(list: readonly T[]): T[] {
    const minutes = ([name]: T) => stageMinutes[name as Script] ?? unknownMinutes;
    return [...list].sort((a, b) => minutes(a) - minutes(b));
}

/** The full browser suite includes the focused tests. Blender also runs the fit checks under --check. */
export function gates(full: boolean): Gate[] {
    const checks: Gate[] = [["check"], ["bake:portraits", "--check"]];
    if (full) checks.push(["test:avatar-tools"], ["build:avatar", "--check"], ["test:e2e"]);
    else checks.push(["test:e2e", "wardrobe", "mira-studio", "dressing-room", "outfit-links", "accessibility", "first-play-budget"]);
    return byCost(checks);
}

const prose = /^(docs\/|.*\.md$|LICENSE|NOTICE)/;

/**
 * Gates for the paths changed since `base`: `check` always, then each matched guide's gates.
 * A code path no guide claims falls back to the default gates. Browser runs merge into one.
 */
export function changedGates(paths: readonly string[], base: string): Gate[] {
    if (!paths.length) return [];
    const listed: string[][] = [["check"]];
    for (const { gates: commands } of matchingChecks([...paths])) listed.push(...commands.map(line => line.split(/\s+/)));
    const claimed = new Set(matchingChecks([...paths]).flatMap(check => check.matches));
    if (paths.some(path => !claimed.has(path) && !prose.test(path))) listed.push(...gates(false).map(gate => [...gate]));
    for (const gate of listed) {
        const since = gate.indexOf("--since");
        if (since >= 0) gate[since + 1] = base;
    }
    const known = (gate: string[]): gate is [Script, ...string[]] => gate[0]! in scripts;
    const unknown = listed.find(gate => !known(gate));
    if (unknown) throw new Error(`Unknown script in a gates header: ${unknown.join(" ")}`);
    const browser = listed.filter(([name]) => name === "test:e2e");
    const specs = browser.some(gate => gate.length === 1) ? [] : [...new Set(browser.flatMap(gate => gate.slice(1)))];
    const rest = [...new Map(listed.filter(known).filter(([name]) => name !== "test:e2e").map(gate => [gate.join(" "), gate])).values()];
    return byCost(browser.length ? [...rest, ["test:e2e", ...specs]] : rest);
}

/** Paths changed against a Git ref, plus uncommitted and untracked files. */
export function changedPaths(base: string) {
    const git = (...args: string[]) => {
        const run = Bun.spawnSync(["git", ...args]);
        if (!run.success) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
        return run.stdout.toString().split("\n").filter(Boolean);
    };
    return [...new Set([...git("diff", "--name-only", base, "--"), ...git("ls-files", "--others", "--exclude-standard")])];
}

/** Gate details that `--plan` prints after the command, so a long gate shows its size before the run. */
const planDetails: Partial<Record<Script, (args: string[]) => Promise<string>>> = {
    "build:avatar": async args => {
        const { values } = parseArgs({ args, strict: false, options: {
            only: { type: "string", multiple: true }, since: { type: "string" }, jobs: { type: "string" }, check: { type: "boolean" },
        } });
        const only = new Set(values.only as string[] | undefined);
        let looks = cast.filter(row => !only.size || only.has(row.key));
        if (typeof values.since === "string") looks = await rebuiltSince(looks, values.since);
        const jobs = avatarJobs(values.check ? "check" : "write", values.jobs as string | undefined);
        return `${looks.length} ${looks.length === 1 ? "look" : "looks"}, ${jobs} Blender ${jobs === 1 ? "job" : "jobs"}`;
    },
};

/** Elapsed time as `42s`, `9m 03s` or `1h 05m`. */
export function formatDuration(ms: number) {
    const seconds = Math.round(ms / 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${pad(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${pad(Math.floor(seconds / 60) % 60)}m`;
}

export type StageResult = { label: string; result: "pass" | "FAIL" | "stopped" | "not run"; ms?: number };

/** One row per planned gate, then the total. Failed gates are named after the table. */
export function summary(results: readonly StageResult[]) {
    const width = Math.max("Stage".length, ...results.map(row => row.label.length));
    const row = (stage: string, result: string, time: string) => `${stage.padEnd(width)}  ${result.padEnd(7)}  ${time}`;
    const total = results.reduce((sum, stage) => sum + (stage.ms ?? 0), 0);
    const passed = results.filter(stage => stage.result === "pass").length;
    return [
        row("Stage", "Result", "Time"),
        ...results.map(stage => row(stage.label, stage.result, stage.ms === undefined ? "-" : formatDuration(stage.ms))),
        row("Total", "", formatDuration(total)), "",
        `Automated: ${passed}/${results.length} gates passed.`,
        ...results.filter(stage => stage.result !== "pass").map(stage => `${stage.result === "FAIL" ? "Failed" : "Not finished"}: ${stage.label}`),
    ].join("\n");
}

/** Warn when the machine is already busy: timing budgets and server-start timeouts then fail for reasons outside the change. */
export function loadWarning(load = loadavg()[0]!, cores = availableParallelism()) {
    if (load <= cores) return undefined;
    return `Warning: the 1-minute load average is ${load.toFixed(1)} on ${cores} cores. `
        + "Timing budgets and browser server starts can fail from load alone. Stop other heavy jobs or rerun a failed gate alone.";
}

const label = (gate: Gate) => `bun run ${gate.join(" ")}`;

async function plan(checks: readonly Gate[]) {
    for (const gate of checks) {
        const detail = await planDetails[gate[0]]?.([...gate.slice(1)]);
        console.info(detail ? `${label(gate)}  (${detail})` : label(gate));
    }
    console.info("Plan only. No checks ran.");
}

async function run(checks: readonly Gate[]) {
    const warning = loadWarning();
    if (warning) console.warn(warning);
    // A health report is for the default build, not a local study or a previously bundled executable.
    const env = { ...process.env };
    delete env.VITE_AVATAR_STUDY;
    delete env.MYTHMEADOW_TEST_EXECUTABLE;
    delete env.MYTHMEADOW_FIRST_PLAY_BUILD;
    const results: StageResult[] = checks.map(gate => ({ label: label(gate), result: "not run" }));
    let started = 0;
    process.on("SIGINT", () => {
        const current = results.find(stage => stage.result === "not run");
        if (current) Object.assign(current, { result: "stopped", ms: performance.now() - started });
        console.info(`\nInterrupted.\n${summary(results)}`);
        process.exit(130);
    });
    for (const [index, gate] of checks.entries()) {
        const args = [...gate];
        if (gate[0] === "test:e2e") {
            await mkdir("test-results", { recursive: true });
            args.push("--output", await mkdtemp("test-results/doctor-"));
        }
        const stage = results[index]!;
        console.info(`\n[${index + 1}/${checks.length}] Running ${stage.label}`);
        started = performance.now();
        const child = Bun.spawn([process.execPath, "run", ...args], { env, stdout: "inherit", stderr: "inherit" });
        const passed = await child.exited === 0;
        Object.assign(stage, { result: passed ? "pass" : "FAIL", ms: performance.now() - started });
        const line = `[${index + 1}/${checks.length}] ${passed ? "Passed" : "FAILED"} ${stage.label} in ${formatDuration(stage.ms!)}`;
        if (passed) console.info(line);
        else console.error(line);
    }
    console.info(`\n${summary(results)}`);
    if (results.some(stage => stage.result !== "pass")) process.exitCode = 1;
}

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        full: { type: "boolean" }, plan: { type: "boolean" }, changed: { type: "boolean" },
        since: { type: "string", default: "main" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.info(["Usage: bun run doctor [--full | --changed [--since ref]] [--plan]",
            "--full adds uv, Blender and all browser tests, including LAN.",
            "--changed runs only the gates of the guides that match paths changed since ref (default main).",
            "--plan lists commands only, in run order, with the number of looks for the avatar check.",
            "Gates run from short to long (stageMinutes in scripts/doctor.ts). A failed gate does not stop the others."].join("\n"));
        process.exit(0);
    }
    if (values.full && values.changed) throw new Error("Choose --full or --changed.");
    const changed = values.changed ? changedPaths(values.since) : [];
    if (values.changed) console.info(`${changed.length} paths changed since ${values.since}.`);
    const checks = values.changed ? changedGates(changed, values.since) : gates(Boolean(values.full));
    if (values.plan) await plan(checks);
    else await run(checks);
    console.info("Manual: inspect the cast and default scene, then test on supported phones. See docs/project/playtest.md.");
}
