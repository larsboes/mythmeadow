import { lstatSync, readlinkSync, renameSync, writeFileSync } from "node:fs";
import { changedPaths, gitOutput } from "./changes";

type Mode = "quick" | "scan";
type Snapshot = { key: string; files: Record<string, string> };

/** A link is an input, not permission to read its target. Stream large assets one at a time. */
async function fingerprint(path: string) {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return "deleted";
    const hash = new Bun.CryptoHasher("sha256");
    if (stat.isSymbolicLink()) return `link:${hash.update(readlinkSync(path)).digest("hex")}`;
    if (!stat.isFile()) throw new Error(`Not a regular file: ${path}`);
    for await (const chunk of Bun.file(path).stream()) hash.update(chunk);
    return `${stat.mode}:${hash.digest("hex")}`;
}

async function context(mode: Mode) {
    const hash = new Bun.CryptoHasher("sha256").update(JSON.stringify([Bun.version, process.platform, process.arch]));
    if (mode === "scan") {
        const version = Bun.spawnSync(["gitleaks", "version"]);
        if (!version.success) throw new Error("Cannot read the Gitleaks version.");
        hash.update(version.stdout).update(process.env.GITLEAKS_CONFIG_TOML ?? "");
        for (const path of [process.env.GITLEAKS_CONFIG || ".gitleaks.toml", ".gitleaksignore"]) hash.update(await fingerprint(path));
    } else {
        for (const path of ["package.json", "bun.lock", "tsconfig.json", "bunfig.toml"]) hash.update(await fingerprint(path));
    }
    return hash.digest("hex");
}

async function snapshot(base: string, mode: Mode): Promise<Snapshot> {
    if (!base || base.startsWith("-")) throw new Error("Expected a Git ref after --since.");
    const tree = gitOutput("rev-parse", "--verify", "--end-of-options", `${base}^{tree}`).trim();
    const files: Record<string, string> = Object.create(null);
    for (const path of changedPaths(tree).sort()) files[path] = await fingerprint(path);
    return { key: `${tree}:${await context(mode)}`, files };
}

/** Include paths restored to the base: other edits can still depend on the reverted code. */
export function delta(now: Snapshot, last?: Snapshot) {
    const before = last?.key === now.key ? last.files : {};
    return [...new Set([...Object.keys(now.files), ...Object.keys(before)])]
        .filter(path => now.files[path] !== before[path]);
}

async function readStamp(file: string): Promise<Snapshot | undefined> {
    const stamp = Bun.file(file);
    if (!await stamp.exists()) return;
    try {
        const saved: Snapshot = await stamp.json();
        if (typeof saved?.key === "string" && saved.files && typeof saved.files === "object" && !Array.isArray(saved.files)) return saved;
    } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
    }
    console.warn("Invalid local checkpoint. Checking the Git diff instead.");
}

/** A plan never writes. Only the caller that passed every selected check can advance the stamp. */
export async function checkpoint(base: string, mode: Mode, fresh: boolean) {
    const file = gitOutput("rev-parse", "--git-path", `mythmeadow-${mode}-v1.json`).trim();
    const now = await snapshot(base, mode);
    const last = fresh ? undefined : await readStamp(file);
    const paths = delta(now, last);
    const regular = paths.filter(path => Object.hasOwn(now.files, path) && /^\d+:/.test(now.files[path]!));
    return {
        paths, regular, count: Object.keys(now.files).length,
        async save() {
            if (JSON.stringify(await snapshot(base, mode)) !== JSON.stringify(now)) {
                throw new Error("Inputs changed during verification. No checkpoint saved. Run the check again.");
            }
            const temp = `${file}.${process.pid}.tmp`;
            writeFileSync(temp, JSON.stringify(now), { mode: 0o600 });
            renameSync(temp, file);
        },
    };
}
