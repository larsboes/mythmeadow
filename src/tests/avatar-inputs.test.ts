import { expect, test } from "bun:test";
import { changedLooks, readInputs } from "../../scripts/avatar-inputs";
import { cast } from "../client/render/avatar/avatar-cast";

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
