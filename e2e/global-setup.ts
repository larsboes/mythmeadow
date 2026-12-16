/**
 * Build the browser files once per test run, so test servers do not each run a Vite build at startup.
 * Not used with `MYTHMEADOW_TEST_EXECUTABLE`, which carries its own files.
 */
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The folder of the run's shared build. Workers inherit it; `startFarmServer` reads it. */
export const sharedBuildVariable = "MYTHMEADOW_E2E_BROWSER_FILES";

const builder = fileURLToPath(new URL("./shared-build.ts", import.meta.url));

/** Build into a new temporary folder and return a function that removes it. Nothing with an executable under test. */
export async function buildShared(env = process.env): Promise<{ dir: string; remove: () => Promise<void> } | undefined> {
    if (env.MYTHMEADOW_TEST_EXECUTABLE) return;
    const dir = await mkdtemp(join(tmpdir(), "mythmeadow-e2e-build-"));
    const remove = () => rm(dir, { recursive: true, force: true });
    // A Bun child, because Playwright may load this file in Node, and the build needs Bun.
    const run = spawnSync("bun", [builder, dir], { env, stdio: "inherit" });
    if (run.status !== 0) {
        await remove();
        throw new Error(`Shared browser build failed (${run.status ?? run.signal ?? run.error?.message}).`);
    }
    return { dir, remove };
}

/** Reuse a build from the caller (the phased runner); otherwise build for this Playwright invocation. */
export default async function globalSetup() {
    if (process.env[sharedBuildVariable]) return;
    const shared = await buildShared();
    if (!shared) return;
    process.env[sharedBuildVariable] = shared.dir;
    return shared.remove;
}
