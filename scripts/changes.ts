/** Run Git in a checkout without taking optional locks, so a status read never blocks another session. */
export function gitIn(cwd: string, args: readonly string[], stdin?: string) {
    const run = Bun.spawnSync(["git", "--no-optional-locks", ...args], { cwd, stdin: stdin === undefined ? "ignore" : Buffer.from(stdin) });
    if (!run.success) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
    return run.stdout.toString();
}

export const gitOutput = (...args: string[]) => gitIn(process.cwd(), args);

/** Keep filenames intact, and report a rename to both the old and new owners. */
export function changedPaths(base: string) {
    if (!base || base.startsWith("-")) throw new Error("Expected a Git ref after --since.");
    const diff = gitOutput("diff", "--no-renames", "--name-only", "-z", base, "--");
    const added = gitOutput("ls-files", "-z", "--others", "--exclude-standard");
    return [...new Set((diff + added).split("\0").filter(Boolean))];
}

/** On main itself include local commits not yet in the tracking ref. Never fetch during checks. */
export function defaultBase() {
    const main = Bun.spawnSync(["git", "branch", "--show-current"]).stdout.toString().trim() === "main";
    if (main && Bun.spawnSync(["git", "rev-parse", "--verify", "--quiet", "origin/main"]).success) return "origin/main";
    return "main";
}

export const prose = /^(docs\/|.*\.md$|LICENSE|NOTICE)/;
