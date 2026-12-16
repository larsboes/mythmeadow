import { expect, test } from "bun:test";
import { mkdtemp, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { portraitKey } from "../../scripts/portrait-cache";

test("portrait verification includes dynamic inputs, outputs and the browser, but not unrelated test edits", async () => {
    const root = await mkdtemp(join(tmpdir(), "mythmeadow-portraits-"));
    try {
        const key = () => portraitKey(root, "chromium");
        const initial = await key();
        await Bun.write(join(root, "src/tests/check.test.ts"), "change");
        expect(await key()).toBe(initial);
        expect(await portraitKey(root, "new chromium")).not.toBe(initial);
        for (const file of ["scripts/outfit-cards.ts", "src/client/render/avatar/test.ts", "src/domain/characters.ts",
            "art/characters/meshes/x.mesh", "art/characters/concepts/x.webp", "art/characters/ui/card.webp", "bun.lock"]) {
            const path = join(root, file);
            await Bun.write(path, "a");
            const before = await key();
            expect(before, file).not.toBe(initial);
            await Bun.write(path, "b");
            expect(await key(), file).not.toBe(before);
            await unlink(path);
            expect(await key(), file).toBe(initial);
        }
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
