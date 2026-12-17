/** Content state of a checkout and receipts for gates that passed on it. Reads Git and writes nothing into the repository. */
import { lstatSync, readFileSync, readlinkSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gitIn as git } from "./changes";

/** Notes that no build, bake or browser test reads. Markdown under `src/` stays an input: the browser build embeds it. */
export const notes = /^(docs\/|[^/]+\.md$|LICENSE$|NOTICE)/;

/**
 * Every tracked and untracked path with its mode and blob ID. The index supplies unchanged files.
 * Only paths that `git status` reports are hashed, and `hash-object` stores no object.
 * The result does not depend on a base ref, so a commit of the same content keeps it.
 */
export function treeState(cwd = process.cwd()) {
    const state = new Map<string, string>();
    for (const row of git(cwd, ["ls-files", "-s", "-z"]).split("\0")) {
        const tab = row.indexOf("\t");
        if (tab < 0) continue;
        const [mode, blob] = row.slice(0, tab).split(" ");
        state.set(row.slice(tab + 1), `${mode}:${blob}`);
    }
    const files: { path: string; mode: string }[] = [];
    const changed = git(cwd, ["status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"]);
    for (const path of changed.split("\0").filter(Boolean).map(line => line.slice(3))) {
        const stat = lstatSync(join(cwd, path), { throwIfNoEntry: false });
        if (!stat) state.delete(path);
        else if (stat.isSymbolicLink()) state.set(path, `link:${readlinkSync(join(cwd, path))}`);
        else if (stat.isFile()) {
            if (path.includes("\n")) throw new Error(`Cannot fingerprint a filename with a line break: ${JSON.stringify(path)}`);
            files.push({ path, mode: stat.mode & 0o111 ? "100755" : "100644" });
        }
    }
    if (files.length) {
        const ids = git(cwd, ["hash-object", "--stdin-paths"], files.map(file => file.path).join("\n") + "\n").trimEnd().split("\n");
        if (ids.length !== files.length) throw new Error("git hash-object did not return one ID per changed file.");
        files.forEach(({ path, mode }, i) => state.set(path, `${mode}:${ids[i]}`));
    }
    return state;
}

/**
 * One key per gate and content state. `withNotes` is for gates that read the docs, such as the repository rules.
 * `context` holds what the tree does not: tool versions and the commit that a `--since` argument names.
 */
export function gateKey(gate: readonly string[], state: ReadonlyMap<string, string>, withNotes: boolean, context: readonly string[] = []) {
    const hash = new Bun.CryptoHasher("sha256").update(JSON.stringify([gate, context]));
    for (const path of [...state.keys()].sort()) {
        if (withNotes || !notes.test(path)) hash.update(`\0${path}\0${state.get(path)}`);
    }
    return hash.digest("hex");
}

export type Receipt = { gate: string; passedAt: string; ms: number; cpuSeconds?: number };
type Store = Record<string, Receipt>;
const kept = 300;

/** Worktrees of one repository share the store: identical content is identical in each of them. */
export const receiptFile = (cwd = process.cwd(), name = "mythmeadow-receipts-v1.json") =>
    join(git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim(), name);

export function readReceipts(file = receiptFile()): Store {
    try {
        const saved: unknown = JSON.parse(readFileSync(file, "utf8"));
        if (saved && typeof saved === "object" && !Array.isArray(saved)) return saved as Store;
    } catch (error) {
        if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return {};
}

/** Only a gate that passed may call this. Keep the newest receipts and replace the file in one rename. */
export function saveReceipt(key: string, receipt: Receipt, file = receiptFile(), limit = kept) {
    const all = Object.entries({ ...readReceipts(file), [key]: receipt })
        .sort(([, a], [, b]) => b.passedAt.localeCompare(a.passedAt)).slice(0, limit);
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(Object.fromEntries(all)), { mode: 0o600 });
    renameSync(temp, file);
}

/** The last recorded duration of each gate command, for ordering and estimates. */
export function recordedMs(store: Store) {
    const times = new Map<string, number>();
    for (const { gate, ms } of Object.values(store).sort((a, b) => a.passedAt.localeCompare(b.passedAt))) times.set(gate, ms);
    return times;
}
