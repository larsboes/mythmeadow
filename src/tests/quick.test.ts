import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { delta } from "../../scripts/checkpoint";
import { scanCommand } from "../../scripts/checks";

test("a checkpoint includes reversions, edits, deletions and new files, and resets on a new base", () => {
    const last = { key: "a", files: { one: "1", two: "2", three: "3", four: "4" } };
    const now = { key: "a", files: { one: "1", two: "new", three: "deleted", five: "5" } };
    expect(delta(now, last).sort()).toEqual(["five", "four", "three", "two"]);
    expect(delta(now, now)).toEqual([]);
    expect(delta({ ...now, key: "b" }, last)).toEqual(Object.keys(now.files));
});

test("Gitleaks gets exactly one redacted target, never a list of paths or an option", () => {
    expect(scanCommand("--unusual name.ts")).toEqual(["gitleaks", "dir", "--redact=100", "--no-banner", "./--unusual name.ts"]);
});

test("quick advances only after success, reruns dependents after edits, and ignores earlier unchanged edits", () => {
    const cwd = mkdtempSync(join(tmpdir(), "mythmeadow-quick-"));
    const write = (file: string, text: string) => writeFileSync(join(cwd, file), text);
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
    function run(cmd: string[], success = true) {
        const result = Bun.spawnSync(cmd, { cwd, env });
        const text = result.stdout.toString() + result.stderr.toString();
        expect(result.success, text).toBe(success);
        return text;
    }
    const quick = [process.execPath, resolve(import.meta.dirname, "../../scripts/checks.ts"), "--quick", "--since"];
    try {
        run(["git", "init", "-q"]);
        mkdirSync(join(cwd, "src/tests"), { recursive: true });
        write(".gitignore", "test-results/\n");
        write("src/value.ts", "export const value = 0;");
        write("src/tests/value.test.ts", 'import {test, expect} from "bun:test"; import {value} from "../value"; test("value", () => expect(value).toBeGreaterThan(0));');
        write("src/tests/unrelated.test.ts", 'throw new Error("unrelated test ran");');
        write("src/tests/repo-rules.test.ts", 'import {test} from "bun:test"; test("rules", () => {});');
        run(["git", "add", "."]);
        quick.push(run(["git", "write-tree"]).trim());
        write("src/value.ts", "export const value = -1;");
        run(["git", "add", "src/value.ts"]);
        expect(run([...quick, "--plan"])).toContain("value.test.ts");
        expect(run(quick, false)).toContain("value.test.ts");
        expect(run([...quick, "--plan"])).toContain("value.test.ts");
        write("src/value.ts", "export const value = 1;");
        expect(run(quick)).toContain("value.test.ts");
        expect(run(quick)).toContain("No local checks selected");
        write("new note.md", "add a note");
        const note = run(quick);
        expect(note).toContain("repo-rules.test.ts");
        expect(note).not.toContain("value.test.ts");
        expect(run([...quick, "--fresh", "--plan"])).toContain("value.test.ts");
        write("src/value.ts", "export const value = 2;");
        expect(run(quick)).toContain("value.test.ts");
        write("src/tests/value.test.ts", 'import {test} from "bun:test"; test("concurrent edit", () => { require("node:fs").writeFileSync("src/value.ts", "export const value = 3;"); });');
        expect(run(quick, false)).toContain("Inputs changed during verification");
        expect(run([...quick, "--plan"])).toContain("value.test.ts");
    } finally {
        rmSync(cwd, { force: true, recursive: true });
    }
});
