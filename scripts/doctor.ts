/** Run existing gates in sequence. Never regenerate stale art or turn a failed check into a warning. */
import { existsSync } from "node:fs";
import { mkdtemp, mkdir } from "node:fs/promises";
import { availableParallelism, loadavg } from "node:os";
import { parseArgs } from "node:util";
import { scripts } from "../package.json";
import { cast } from "../src/client/render/avatar/avatar-cast";
import { rebuiltSince } from "./avatar-inputs";
import { avatarJobs } from "./build-avatar";
import { blenderVersion, lookChecks } from "./look-checks";
import { matchingChecks } from "./status";
import { changedPaths, defaultBase, gitOutput, prose } from "./changes";
import { gateKey, readReceipts, recordedMs, saveReceipt, treeState, type Receipt } from "./receipts";
import { cpuSeconds, runStage, testEnv, testResources, usageLabel } from "./test-resources";

type Script = keyof typeof scripts;
type Gate = readonly [Script, ...string[]];

/**
 * Rough minutes per gate script, used until a gate has a recorded pass on this machine.
 * Doctor runs cheap gates first, so that a failure shows before the long ones.
 * From the `bun run doctor --changed` log of 2026-12-16 (367 paths): `check` under 1, `test:e2e` about 9,
 * `build:avatar --check` about 55 for 253 looks on one Blender job. The other values are estimates.
 */
export const stageMinutes: Readonly<Partial<Record<Script, number>>> = {
    check: 1, quick: 1, site: 1, "bake:portraits": 2, "test:avatar-tools": 2, shot: 3, "test:e2e": 9, "build:avatar": 55,
};
/** A gate script without an entry in `stageMinutes` runs after the known short gates and before the long ones. */
const unknownMinutes = 10;

/** Stable sort by the last recorded duration of the same command, else by `stageMinutes`. Ties keep their planned order. */
export function byCost<T extends readonly [string, ...string[]]>(list: readonly T[], recorded: ReadonlyMap<string, number> = new Map()): T[] {
    const minutes = (gate: T) => {
        const ms = recorded.get(label(gate));
        return ms === undefined ? stageMinutes[gate[0] as Script] ?? unknownMinutes : ms / 60_000;
    };
    return [...list].sort((a, b) => minutes(a) - minutes(b));
}

/** Unclaimed source still needs the editor, accessibility and first-play smoke checks. */
const fallback = ["wardrobe", "mira-studio", "dressing-room", "outfit-links", "accessibility", "first-play-budget"];

/** Match guides once. An unfiltered browser gate subsumes all focused runs. */
export function changedGates(paths: readonly string[], base: string, recorded?: ReadonlyMap<string, number>): Gate[] {
    if (!paths.length) return [];
    // A guide can also consume prose or a screenshot as build input.
    const listed: string[][] = paths.every(path => prose.test(path)) ? [["quick", "--since", base, "--fresh"]] : [["check"]];
    const guides = matchingChecks([...paths]);
    for (const { gates } of guides) listed.push(...gates.map(line => line.split(/\s+/)));
    const claimed = new Set(guides.flatMap(check => check.matches));
    let unclaimed = false;
    for (const path of paths) {
        if (prose.test(path)) continue;
        if (/^scripts\/(?:score-avatars|test-avatar-score|avatar_rank)\.py$/.test(path)) listed.push(["test:avatar-tools"]);
        if (claimed.has(path) || path.startsWith("src/tests/")) continue;
        if (path.startsWith("e2e/") && path.endsWith(".e2e.ts") && existsSync(path)) {
            listed.push(["test:e2e", path]);
        } else if (path.startsWith("e2e/") || ["scripts/e2e.ts", "playwright.config.ts", "bun.lock"].includes(path)) {
            listed.push(["test:e2e"]);
        } else {
            unclaimed = true;
        }
    }
    if (unclaimed) listed.push(["bake:portraits", "--check"], ["test:e2e", ...fallback]);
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
    return byCost(browser.length ? [...rest, ["test:e2e", ...specs]] : rest, recorded);
}

/** Gate details that `--plan` prints after the command, so a long gate shows its size before the run. */
const planDetails: Partial<Record<Script, (args: string[]) => Promise<string>>> = {
    "build:avatar": async args => {
        const { values } = parseArgs({ args, strict: false, options: {
            only: { type: "string", multiple: true }, since: { type: "string" }, jobs: { type: "string" }, check: { type: "boolean" },
            fresh: { type: "boolean" },
        } });
        const only = new Set(values.only as string[] | undefined);
        let looks = cast.filter(row => !only.size || only.has(row.key));
        if (typeof values.since === "string") looks = await rebuiltSince(looks, values.since);
        const jobs = avatarJobs(values.check ? "check" : "write", values.jobs as string | undefined);
        const reused = values.check ? (await (await lookChecks({ fresh: values.fresh === true })).passed(looks)).size : 0;
        return `${looks.length - reused} ${looks.length - reused === 1 ? "look" : "looks"}${reused ? ` (${reused} reused)` : ""}, ` +
            `${jobs} Blender ${jobs === 1 ? "job" : "jobs"}`;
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

export type StageResult = { label: string; result: "pass" | "reused" | "FAIL" | "stopped" | "not run"; ms?: number };
const passed = (stage: StageResult) => stage.result === "pass" || stage.result === "reused";

/** One row per planned gate, then the total. A reused gate passed earlier on the same inputs. Failed gates are named after the table. */
export function summary(results: readonly StageResult[]) {
    const width = Math.max("Stage".length, ...results.map(row => row.label.length));
    const row = (stage: string, result: string, time: string) => `${stage.padEnd(width)}  ${result.padEnd(7)}  ${time}`;
    const total = results.reduce((sum, stage) => sum + (stage.ms ?? 0), 0);
    const reused = results.filter(stage => stage.result === "reused").length;
    return [
        row("Stage", "Result", "Time"),
        ...results.map(stage => row(stage.label, stage.result, stage.ms === undefined ? "-" : formatDuration(stage.ms))),
        row("Total", "", formatDuration(total)), "",
        `Automated: ${results.filter(passed).length}/${results.length} gates passed${reused ? ` (${reused} reused from an earlier pass on the same inputs)` : ""}.`,
        ...results.filter(stage => !passed(stage)).map(stage => `${stage.result === "FAIL" ? "Failed" : "Not finished"}: ${stage.label}`),
    ].join("\n");
}

/** Warn when the machine is already busy: timing budgets and server-start timeouts then fail for reasons outside the change. */
export function loadWarning(load = loadavg()[0]!, cores = availableParallelism()) {
    if (load <= cores) return undefined;
    return `Warning: the 1-minute load average is ${load.toFixed(1)} on ${cores} cores. `
        + "Timing budgets and browser server starts can fail from load alone. Stop other heavy jobs or rerun a failed gate alone.";
}

function label(gate: readonly string[]) {
    return `bun run ${gate.join(" ")}`;
}

/** Gates that read the docs: the repository rules inside the unit suite, and the field guide. */
const noteGates: ReadonlySet<string> = new Set<Script>(["check", "quick", "site"]);

/** What a gate depends on besides the files: the runtime, the commit behind `--since`, and Blender for mesh checks. */
function gateContext(gate: Gate) {
    const context = [Bun.version, process.platform, process.arch, process.env.E2E_CPU_THROTTLE ?? ""];
    const since = gate.indexOf("--since");
    if (since >= 0) context.push(gitOutput("rev-parse", "--verify", "--end-of-options", `${gate[since + 1]}^{commit}`).trim());
    if (gate[0] === "build:avatar") context.push(blenderVersion());
    return context;
}

/** The job count follows the machine's load, and a mesh check's `--fresh` only skips reuse. Neither changes what a gate verifies. */
function receiptKey(gate: Gate) {
    const jobs = gate.indexOf("--jobs");
    const stable = gate.filter((arg, i) => (gate[0] !== "build:avatar" || arg !== "--fresh") && (jobs < 0 || (i !== jobs && i !== jobs + 1)));
    return gateKey(stable, treeState(), noteGates.has(gate[0]), gateContext(gate));
}

const when = (receipt: Receipt) => `${receipt.passedAt.slice(0, 16).replace("T", " ")} UTC`;

async function plan(checks: readonly Gate[], fresh: boolean) {
    const store = fresh ? {} : readReceipts();
    for (const gate of checks) {
        const prior = store[receiptKey(gate)];
        const detail = prior ? `reused: passed on the same inputs at ${when(prior)}` : await planDetails[gate[0]]?.(gate.slice(1));
        console.info(detail ? `${label(gate)}  (${detail})` : label(gate));
    }
    console.info("Plan only. No checks ran.");
}

async function run(checks: readonly Gate[], fresh: boolean) {
    // Doctor holds no slot. Each gate takes its own, so other worktrees can run between gates.
    const store = fresh ? {} : readReceipts();
    const warning = loadWarning();
    if (warning) console.warn(warning);
    // A health report is for the default build, not a local study or a previously bundled executable.
    const env = testEnv();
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
        const key = receiptKey(gate);
        const prior = store[key];
        if (prior) {
            results[index]!.result = "reused";
            console.info(`\n[${index + 1}/${checks.length}] Reused ${results[index]!.label}: passed on the same inputs at ${when(prior)}`);
            continue;
        }
        const args = [...gate];
        if (gate[0] === "test:e2e") {
            await mkdir("test-results", { recursive: true });
            args.push("--output", await mkdtemp("test-results/doctor-"));
        }
        const stage = results[index]!;
        console.info(`\n[${index + 1}/${checks.length}] Running ${stage.label}`);
        started = performance.now();
        const { status, ms, usage } = await runStage([process.execPath, "run", ...args], env);
        Object.assign(stage, { result: status === 0 ? "pass" : "FAIL", ms });
        const line = `[${index + 1}/${checks.length}] ${status === 0 ? "Passed" : "FAILED"} ${stage.label} in ${formatDuration(ms)}${usageLabel(usage)}`;
        if (status !== 0) console.error(line);
        else {
            console.info(line);
            // A pass certifies the files it ran on. An edit during the gate leaves no receipt.
            if (receiptKey(gate) === key) saveReceipt(key, { gate: stage.label, passedAt: new Date().toISOString(), ms, cpuSeconds: cpuSeconds(usage) });
            else console.warn("Files changed during this gate. No receipt saved.");
        }
    }
    console.info(`\n${summary(results)}`);
    if (!results.every(passed)) process.exitCode = 1;
}

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        plan: { type: "boolean" }, fresh: { type: "boolean" }, since: { type: "string" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.info(["Usage: bun run doctor [--since ref] [--plan] [--fresh]",
            "Select gates from changed paths. Skip a gate that already passed on the same file contents and tools.",
            "--fresh runs every selected gate again.",
            "--since replaces the default base (main, or origin/main on main when available).",
            "--plan lists commands without running them. A failed gate does not stop later gates."].join("\n"));
        process.exit(0);
    }
    const base = values.since ?? defaultBase();
    const changed = changedPaths(base);
    const resources = testResources();
    console.info(`${changed.length} paths changed since ${base}. Profile: ${resources.profile}.`);
    const checks = changedGates(changed, base, recordedMs(readReceipts())).map((gate): Gate => {
        if (gate[0] !== "build:avatar") return gate;
        const extra: string[] = [];
        if (!gate.includes("--jobs") && resources.profile !== "unrestricted") {
            extra.push("--jobs", String(Math.min(avatarJobs("check"), resources.browsers)));
        }
        // A mesh check skips looks that passed on the same inputs. Doctor's --fresh checks every look again.
        if (values.fresh && gate.includes("--check")) extra.push("--fresh");
        return [...gate, ...extra];
    });
    if (!checks.length) {
        console.info("No changed paths. No checks ran.");
        process.exit(0);
    }
    if (checks.some(([name]) => name === "check")) {
        const input = changed.find(path => !prose.test(path));
        console.info(`Integration: ${input} selects types, lint and all unit tests. Use bun run quick during edits.`);
    }
    if (checks.some(gate => gate[0] === "test:e2e" && gate.length === 1)) {
        console.info("Integration: a shared browser input or guide selects both browser projects.");
    }
    if (values.plan) await plan(checks, Boolean(values.fresh));
    else await run(checks, Boolean(values.fresh));
    if (checks.some(([script]) => script === "test:e2e" || script === "shot")) {
        console.info("Manual: follow the matching review guides. See docs/project/playtest.md.");
    }
}
