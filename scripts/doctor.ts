/** Run existing gates in sequence. Never regenerate stale art or turn a failed check into a warning. */
import { mkdtemp, mkdir } from "node:fs/promises";
import { parseArgs } from "node:util";
import { scripts } from "../package.json";
import { matchingChecks } from "./status";

type Gate = readonly [keyof typeof scripts, ...string[]];

/** The full browser suite includes the focused tests. Blender also runs the fit checks under --check. */
export function gates(full: boolean): Gate[] {
    const checks: Gate[] = [["check"], ["bake:portraits", "--check"]];
    if (full) checks.push(["test:avatar-tools"], ["build:avatar", "--check"], ["test:e2e"]);
    else checks.push(["test:e2e", "wardrobe", "mira-studio", "dressing-room", "outfit-links", "accessibility", "first-play-budget"]);
    return checks;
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
    const known = (gate: string[]): gate is [keyof typeof scripts, ...string[]] => gate[0]! in scripts;
    const unknown = listed.find(gate => !known(gate));
    if (unknown) throw new Error(`Unknown script in a gates header: ${unknown.join(" ")}`);
    const browser = listed.filter(([name]) => name === "test:e2e");
    const specs = browser.some(gate => gate.length === 1) ? [] : [...new Set(browser.flatMap(gate => gate.slice(1)))];
    const rest = [...new Map(listed.filter(known).filter(([name]) => name !== "test:e2e").map(gate => [gate.join(" "), gate])).values()];
    return browser.length ? [...rest, ["test:e2e", ...specs]] : rest;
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

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        full: { type: "boolean" }, plan: { type: "boolean" }, changed: { type: "boolean" },
        since: { type: "string", default: "main" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.info(["Usage: bun run doctor [--full | --changed [--since ref]] [--plan]",
            "--full adds uv, Blender and all browser tests, including LAN.",
            "--changed runs only the gates of the guides that match paths changed since ref (default main).",
            "--plan lists commands only."].join("\n"));
        process.exit(0);
    }
    if (values.full && values.changed) throw new Error("Choose --full or --changed.");
    const changed = values.changed ? changedPaths(values.since) : [];
    if (values.changed) console.info(`${changed.length} paths changed since ${values.since}.`);
    const checks = values.changed ? changedGates(changed, values.since) : gates(Boolean(values.full));
    const failed: string[] = [];
    // A health report is for the default build, not a local study or a previously bundled executable.
    const env = { ...process.env };
    delete env.VITE_AVATAR_STUDY;
    delete env.MYTHMEADOW_TEST_EXECUTABLE;
    delete env.MYTHMEADOW_FIRST_PLAY_BUILD;
    for (const gate of checks) {
        const label = `bun run ${gate.join(" ")}`;
        if (values.plan) { console.info(label); continue; }
        const args = [...gate];
        if (gate[0] === "test:e2e") {
            await mkdir("test-results", { recursive: true });
            args.push("--output", await mkdtemp("test-results/doctor-"));
        }
        console.info(`\nRunning ${label}`);
        const child = Bun.spawn([process.execPath, "run", ...args], { env, stdout: "inherit", stderr: "inherit" });
        if (await child.exited !== 0) failed.push(label);
    }
    if (values.plan) console.info("Plan only. No checks ran.");
    else {
        console.info(`\nAutomated: ${checks.length - failed.length}/${checks.length} gates passed.`);
        for (const label of failed) console.error(`Failed: ${label}`);
        if (failed.length) process.exitCode = 1;
    }
    console.info("Manual: inspect the cast and default scene, then test on supported phones. See docs/project/playtest.md.");
}
