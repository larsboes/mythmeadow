/** Run existing gates in sequence. Never regenerate stale art or turn a failed check into a warning. */
import { mkdtemp, mkdir } from "node:fs/promises";
import { parseArgs } from "node:util";
import { scripts } from "../package.json";

type Gate = readonly [keyof typeof scripts, ...string[]];

/** The full browser suite includes the focused tests. Blender also runs the fit checks under --check. */
export function gates(full: boolean): Gate[] {
    const checks: Gate[] = [["check"], ["bake:portraits", "--check"]];
    if (full) checks.push(["test:avatar-tools"], ["build:avatar", "--check"], ["test:e2e"]);
    else checks.push(["test:e2e", "wardrobe", "mira-studio", "dressing-room", "outfit-links", "accessibility", "first-play-budget"]);
    return checks;
}

if (import.meta.main) {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        full: { type: "boolean" }, plan: { type: "boolean" }, help: { type: "boolean" },
    } });
    if (values.help) {
        console.info("Usage: bun run doctor [--full] [--plan]\n--full adds uv, Blender and all browser tests, including LAN. --plan lists commands only.");
        process.exit(0);
    }
    const checks = gates(Boolean(values.full));
    const failed: string[] = [];
    // A health report is for the default build, not a local study or a previously bundled executable.
    const env = { ...process.env };
    delete env.VITE_AVATAR_STUDY;
    delete env.MYTHMEADOW_TEST_EXECUTABLE;
    delete env.MYTHMEADOW_FIRST_PLAY_BUILD;
    for (const gate of checks) {
        const label = `bun run ${gate.join(" ")}`;
        if (values.plan) { console.info(label); continue; }
        const args = [...gate];
        if (gate[0] === "test:e2e") {
            await mkdir("test-results", { recursive: true });
            args.push("--output", await mkdtemp("test-results/doctor-"));
        }
        console.info(`\nRunning ${label}`);
        const child = Bun.spawn([process.execPath, "run", ...args], { env, stdout: "inherit", stderr: "inherit" });
        if (await child.exited !== 0) failed.push(label);
    }
    if (values.plan) console.info("Plan only. No checks ran.");
    else {
        console.info(`\nAutomated: ${checks.length - failed.length}/${checks.length} gates passed.`);
        for (const label of failed) console.error(`Failed: ${label}`);
        if (failed.length) process.exitCode = 1;
    }
    console.info("Manual: inspect the cast and default scene, then test on supported phones. See docs/project/playtest.md.");
}
