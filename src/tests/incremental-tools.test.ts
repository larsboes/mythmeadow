import { expect, test } from "bun:test";
import { byCost, changedGates, formatDuration, gates, loadWarning, stageMinutes, summary } from "../../scripts/doctor";
import { castPlan, changedPlan } from "../../scripts/cast-review";
import { gallery } from "../../scripts/cast-gallery";
import { matchingChecks, runningChecks } from "../../scripts/status";
import { activeMs, prunable } from "../../scripts/clean-review";
import { functionalWorkers, phases } from "../../scripts/e2e";
import globalSetup, { buildShared, sharedBuildVariable } from "../../e2e/global-setup";
import { readBrowserFiles, writeBrowserFiles } from "../../e2e/shared-build";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";

const join = (list: readonly (readonly string[])[]) => list.map(gate => gate.join(" "));

test("doctor --changed runs only check for prose and nothing without changes", () => {
    expect(changedGates([], "main")).toEqual([]);
    expect(join(changedGates(["docs/development.md", "README.md"], "main"))).toEqual(["check"]);
});

test("doctor --changed follows guide gates, rewrites the base and merges browser runs", () => {
    const plan = join(changedGates(["scripts/character/kit_nordic.py"], "dev"));
    expect(plan).toContain("build:avatar --check --since dev");
    expect(plan.filter(gate => gate.startsWith("test:e2e"))).toHaveLength(1);
    // A full browser suite from one guide replaces focused runs from another.
    expect(join(changedGates(["src/game/actions.ts", "art/characters/linnea-fjord.json"], "main"))).toContain("test:e2e");
});

test("doctor --changed falls back to the default gates for code no guide claims", () => {
    const plan = join(changedGates(["src/server/unclaimed-module.ts"], "main"));
    for (const gate of join(gates(false)).filter(gate => !gate.startsWith("test:e2e"))) expect(plan).toContain(gate);
});

test("doctor runs short gates first and the Blender check last, keeping planned order on ties", () => {
    for (const plan of [gates(false), gates(true), changedGates(["scripts/character/kit_nordic.py", "src/game/actions.ts"], "main")]) {
        expect(plan[0]).toEqual(["check"]);
        const minutes = plan.map(([name]) => stageMinutes[name] ?? 0);
        expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    }
    expect(gates(true).at(-1)).toEqual(["build:avatar", "--check"]);
    expect(join(byCost([["test:e2e", "a"], ["unlisted"], ["check"], ["test:e2e", "b"]])))
        .toEqual(["check", "test:e2e a", "test:e2e b", "unlisted"]);
});

test("doctor times each gate and names failed and unfinished gates after the summary", () => {
    expect([formatDuration(400), formatDuration(42_000), formatDuration(543_000), formatDuration(3_900_000)])
        .toEqual(["0s", "42s", "9m 03s", "1h 05m"]);
    const text = summary([
        { label: "bun run check", result: "pass", ms: 48_000 },
        { label: "bun run test:e2e", result: "FAIL", ms: 540_000 },
        { label: "bun run build:avatar --check", result: "not run" },
    ]);
    expect(text).toMatch(/bun run test:e2e\s+FAIL\s+9m 00s/);
    expect(text).toMatch(/Total\s+9m 48s/);
    expect(text).toContain("Automated: 1/3 gates passed.");
    expect(text).toContain("Failed: bun run test:e2e");
    expect(text).toContain("Not finished: bun run build:avatar --check");
});

test("doctor warns only when the load average already exceeds the cores", () => {
    expect(loadWarning(12, 12)).toBeUndefined();
    expect(loadWarning(18.4, 12)).toContain("18.4 on 12 cores");
});

test("every guide declares gates that name package scripts", () => {
    const samples = ["art/characters/x.json", "src/game/x.ts", "e2e/first-play-budget.e2e.ts", "src/domain/regions/x.ts", "index.html"];
    const checks = matchingChecks(samples);
    expect(checks.map(check => check.name).sort()).toEqual(
        ["avatar-creature-art", "save-and-coop-check", "scene-perf-check", "terrain-authoring", "visual-check"]);
    for (const check of checks) expect(check.gates.length).toBeGreaterThan(0);
    expect(() => changedGates(samples, "main")).not.toThrow();
});

test("a changed-only cast review selects looks by runtime mesh, and all looks after renderer changes", () => {
    const plan = castPlan([]);
    expect(changedPlan(plan, ["art/characters/meshes/linnea-boulevard-detail.webp"]).map(entry => entry.mesh))
        .toEqual(["linnea-boulevard"]);
    expect(changedPlan(plan, ["docs/README.md"])).toEqual([]);
    expect(changedPlan(plan, ["src/client/render/avatar/avatar-rig.ts"])).toHaveLength(plan.length);
});

test("review pruning keeps the newest runs of each kind and every run touched in the last hour", () => {
    const now = 10 * activeMs;
    const run = (kind: string, hoursAgo: number) => ({ path: `${kind}-${hoursAgo}`, kind, modified: now - hoursAgo * activeMs });
    const runs = [run("cast", 5), run("cast", 4), run("cast", 3), run("build", .5), run("build", .2), run("build", 9)];
    expect(prunable(runs, 1, now).map(r => r.path).sort()).toEqual(["build-9", "cast-4", "cast-5"]);
    expect(prunable(runs, 0, now).map(r => r.path)).not.toContain("build-0.5");
    // One-off kinds expire by age even when they are the newest of their kind.
    expect(prunable([run("women", 30), run("rail", 2)], 2, now, 1).map(r => r.path)).toEqual(["women-30"]);
});

test("status lists running bun and Playwright checks but not shells that mention them", () => {
    const ps = ["101 bun scripts/cast-review.ts", "102 node /x/node_modules/.bin/playwright test --output=a",
        "103 /bin/zsh -c bun scripts/cast-review.ts", "104 vim scripts/doctor.ts"].join("\n");
    expect(runningChecks(ps).map(line => line.split(" ")[0])).toEqual(["101", "102"]);
});

test("the browser suite runs functional tests in parallel, then first-play budgets alone, each with its own output", () => {
    expect(phases(["wardrobe", "--output", "out"])).toEqual([
        ["wardrobe", "--project", "functional", "--workers", String(functionalWorkers), "--output", "out/functional"],
        ["wardrobe", "--project", "first-play", "--workers", "1", "--output", "out/first-play"],
    ]);
    expect(phases(["--project", "functional", "--workers", "1"])).toEqual([["--project", "functional", "--workers", "1"]]);
    expect(phases(["--output=x"])[1]).toContain("x/first-play");
});

test("the shared browser build reads back every URL with its text or byte type", async () => {
    const dir = await mkdtemp(joinPath(tmpdir(), "mythmeadow-shared-build-"));
    try {
        const files = new Map<string, string | Uint8Array<ArrayBuffer>>([
            ["/index.html", "<!doctype html>"], ["/assets/a b.wasm", new Uint8Array([0, 1, 255])]]);
        await writeBrowserFiles(dir, files);
        expect(await readBrowserFiles(dir)).toEqual(files);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test("the shared build skips a prebuilt executable and the Playwright setup reuses the runner's build", async () => {
    const saved = { executable: process.env.MYTHMEADOW_TEST_EXECUTABLE, shared: process.env[sharedBuildVariable] };
    try {
        process.env.MYTHMEADOW_TEST_EXECUTABLE = "/nonexistent/mythmeadow";
        expect(await buildShared()).toBeUndefined();
        delete process.env.MYTHMEADOW_TEST_EXECUTABLE;
        process.env[sharedBuildVariable] = "/runner-build";
        expect(await globalSetup()).toBeUndefined();
        expect(process.env[sharedBuildVariable]).toBe("/runner-build");
    } finally {
        for (const [name, value] of [["MYTHMEADOW_TEST_EXECUTABLE", saved.executable], [sharedBuildVariable, saved.shared]] as const) {
            if (value === undefined) delete process.env[name]; else process.env[name] = value;
        }
    }
});

test("a stills gallery links only the captures a stills run writes and says it is not a final review", () => {
    const { choice: _, ...entry } = castPlan(["mei"])[0]!;
    const html = gallery([{ ...entry, source: "card", stills: true }], 1);
    for (const missing of ["motion.webm", "portrait.png", "portrait-left-profile"]) expect(html).not.toContain(missing);
    expect(html).toContain("not a final review");
    expect(gallery([{ ...entry, source: "card" }], 1)).toContain("motion.webm");
});
