import { closeSync, openSync } from "node:fs";
import { getPriority, setPriority, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { testResources } from "./test-resources";

/** lockf locks the inherited descriptor. Keep it open until the caller exits, including on Ctrl-C. */
export function lockJob(file: string) {
    const fd = openSync(file, "a+", 0o600);
    const result = Bun.spawnSync(["/usr/bin/lockf", "-s", "-t", "0", "0"], { stdin: fd });
    if (result.success) return fd;
    closeSync(fd);
    if (result.exitCode === 75) throw new Error("Another Mythmeadow build or check is running. Run bun run status and retry when it finishes.");
    throw new Error(`Cannot lock ${file}: ${result.stderr.toString().trim() || result.exitCode}`);
}

/** Niceness is inherited. Never increase priority above the caller's. */
export function niceIncrement(profile: string) {
    if (process.platform !== "darwin" || profile === "unrestricted") return 0;
    return Math.max(0, (profile === "quiet" ? 15 : 10) - getPriority());
}

/** Serialize Mac verification across worktrees. Doctor's children share its slot, not its scheduling priority. */
export function startJob(kind: "background" | "timing" | "coordinator") {
    if (process.platform !== "darwin") return;
    const git = Bun.spawnSync(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"]);
    const root = git.success ? git.stdout.toString().trim() : resolve(import.meta.dirname, "..");
    const file = join(tmpdir(), `mythmeadow-${Bun.hash(root).toString(16)}.lock`);
    if (process.env.MYTHMEADOW_JOB_LOCK !== file) {
        lockJob(file);
        process.env.MYTHMEADOW_JOB_LOCK = file;
    }
    const increment = niceIncrement(testResources().profile);
    if (kind === "background" && increment) {
        setPriority(getPriority() + increment);
        console.info(`Background job · nice ${getPriority()}`);
    }
}
