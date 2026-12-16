import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changedLooks, digestFiles, readInputs } from "../../scripts/avatar-inputs";
import { cast } from "../client/render/avatar/avatar-cast";

test("Python units share one parse per scan and later scans see edits and missing files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mythmeadow-inputs-"));
    try {
        const path = join(dir, "source.py");
        const entries = [path + "#coat", path + "#hat", path + "#unknown"];
        const coat = "def coat(): pass\n";
        const hat = "def hat(): pass\n";
        const bytes = coat + hat;
        await Bun.write(path, bytes);
        const sources = new Map();
        const digest = await digestFiles(entries, "request", sources);
        expect(sources.size).toBe(1);
        const expected = createHash("sha256").update("request");
        for (const [i, text] of [coat, hat + "\n", bytes].entries()) expected.update(`\0${entries[i]}\0${text}`);
        expect(digest).toBe(expected.digest("hex").slice(0, 16));

        await Bun.write(path, coat + "def hat(): return 1\n");
        expect(await digestFiles(entries, "request", sources)).toBe(digest);
        expect(await digestFiles(entries, "request")).not.toBe(digest);
        expect(await digestFiles([path], "", sources)).toBe(await digestFiles([path]));
        await rm(path);
        const missing = createHash("sha256").update(`\0${entries[0]}\0missing`).digest("hex").slice(0, 16);
        expect(await digestFiles(entries.slice(0, 1))).toBe(missing);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

// Hashes only: no Blender. A full `bun run build:avatar --check` still proves that the sources
// reproduce the committed bytes; this test proves nobody changed one without the other.
test("every fitted look matches the generator inputs recorded at its last build", async () => {
    const stale = (await changedLooks(cast)).map(study => study.key);
    if (stale.length) console.error(`Run: bun run build:avatar --changed (${stale.length} looks)`);
    expect(stale).toEqual([]);
});

test("the input record names only current looks", async () => {
    const keys = new Set<string>(cast.map(row => row.key));
    expect(Object.keys(await readInputs()).filter(key => !keys.has(key))).toEqual([]);
});
