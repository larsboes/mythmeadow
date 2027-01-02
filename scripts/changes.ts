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

/**
 * `origin/main` on main itself, and on a branch when local `main` only lags behind it. Merges on GitHub move the
 * tracking ref with the next fetch, but nothing moves `main` while work happens in other worktrees. A local `main`
 * with its own commits stays the base of a branch. Never fetch during checks.
 */
export function defaultBase(cwd = process.cwd()) {
    const git = (...args: string[]) => Bun.spawnSync(["git", "--no-optional-locks", ...args], { cwd });
    if (!git("rev-parse", "--verify", "--quiet", "origin/main").success) return "main";
    const onMain = git("branch", "--show-current").stdout.toString().trim() === "main";
    return onMain || git("merge-base", "--is-ancestor", "main", "origin/main").success ? "origin/main" : "main";
}

export const prose = /^(docs\/|.*\.md$|LICENSE|NOTICE)/;
