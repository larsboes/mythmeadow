/** Keep filenames intact, and report a rename to both the old and new owners. */
export function changedPaths(base: string) {
    if (!base || base.startsWith("-")) throw new Error("Expected a Git ref after --since.");
    const git = (...args: string[]) => {
        const run = Bun.spawnSync(["git", ...args]);
        if (!run.success) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
        return run.stdout.toString().split("\0").filter(Boolean);
    };
    return [...new Set([...git("diff", "--no-renames", "--name-only", "-z", base, "--"),
        ...git("ls-files", "-z", "--others", "--exclude-standard")])];
}

/** On main itself include local commits not yet in the tracking ref. Never fetch during checks. */
export function defaultBase() {
    const main = Bun.spawnSync(["git", "branch", "--show-current"]).stdout.toString().trim() === "main";
    if (main && Bun.spawnSync(["git", "rev-parse", "--verify", "--quiet", "origin/main"]).success) return "origin/main";
    return "main";
}

export const prose = /^(docs\/|.*\.md$|LICENSE|NOTICE)/;
