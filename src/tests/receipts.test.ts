import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gateKey, readReceipts, recordedMs, saveReceipt, treeState } from "../../scripts/receipts";

function repository() {
    const cwd = mkdtempSync(join(tmpdir(), "mythmeadow-receipts-"));
    const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
    const git = (...args: string[]) => {
        const run = Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args],
            { cwd, env: clean });
        expect(run.success, run.stderr.toString()).toBeTrue();
    };
    const write = (file: string, text: string) => writeFileSync(join(cwd, file), text);
    git("init", "-q", "-b", "main");
    mkdirSync(join(cwd, "src"));
    mkdirSync(join(cwd, "docs"));
    write("src/a.ts", "export const a = 1;\n");
    write("src/notice.md", "embedded\n");
    write("docs/log.md", "# Log\n");
    write("README.md", "# Game\n");
    git("add", ".");
    git("commit", "-q", "-m", "base");
    return { cwd, git, write };
}

test("a gate key ignores notes unless the gate reads them, and follows source edits, new files and removals", () => {
    const { cwd, git, write } = repository();
    try {
        const gate = ["test:e2e", "farm"];
        const key = (withNotes = false) => gateKey(gate, treeState(cwd), withNotes);
        const before = key(), rules = key(true);
        write("docs/log.md", "# Log\n\nAn entry.\n");
        write("README.md", "# Game\n\nMore.\n");
        expect(key()).toBe(before);
        expect(key(true)).not.toBe(rules);
        // A commit of the same content keeps the key, so a push does not invalidate a pass.
        git("commit", "-q", "-am", "notes");
        expect(key()).toBe(before);

        write("src/notice.md", "changed\n");
        expect(key()).not.toBe(before);
        write("src/notice.md", "embedded\n");
        expect(key()).toBe(before);

        write("src/new file.ts", "export {};\n");
        expect(key()).not.toBe(before);
        unlinkSync(join(cwd, "src/new file.ts"));
        expect(key()).toBe(before);

        unlinkSync(join(cwd, "src/a.ts"));
        expect(key()).not.toBe(before);
        symlinkSync("notice.md", join(cwd, "src/a.ts"));
        expect(treeState(cwd).get("src/a.ts")).toBe("link:notice.md");

        expect(gateKey(["test:e2e"], treeState(cwd), false)).not.toBe(key());
        expect(gateKey(gate, treeState(cwd), false, ["chromium 2"])).not.toBe(key());
    } finally {
        rmSync(cwd, { recursive: true, force: true });
    }
});

test("receipts survive a damaged file, keep every recent pass and report the last duration of each gate", () => {
    const dir = mkdtempSync(join(tmpdir(), "mythmeadow-receipt-store-"));
    const file = join(dir, "receipts.json");
    try {
        expect(readReceipts(file)).toEqual({});
        writeFileSync(file, "{");
        expect(readReceipts(file)).toEqual({});
        saveReceipt("k1", { gate: "bun run check", passedAt: "2026-12-17T10:00:00.000Z", ms: 20_000 }, file);
        saveReceipt("k2", { gate: "bun run check", passedAt: "2026-12-17T11:00:00.000Z", ms: 30_000, cpuSeconds: 80 }, file);
        saveReceipt("k3", { gate: "bun run test:e2e", passedAt: "2026-12-17T09:00:00.000Z", ms: 400_000 }, file);
        const store = readReceipts(file);
        expect(Object.keys(store).sort()).toEqual(["k1", "k2", "k3"]);
        expect(Object.fromEntries(recordedMs(store))).toEqual({ "bun run check": 30_000, "bun run test:e2e": 400_000 });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
