import { expect, test } from "bun:test";
import { byCost, changedGates, formatDuration, loadWarning, stageMinutes, summary } from "../../scripts/doctor";
import { checkCommands } from "../../scripts/checks";
import { quickPlan } from "../../scripts/quick-plan";
import { closeSync } from "node:fs";
import { lockJob, niceIncrement } from "../../scripts/test-job";
import { jobBudget, testResources, testEnv } from "../../scripts/test-resources";
import { castPlan, changedPlan } from "../../scripts/cast-review";
import { defaultBase, gitIn } from "../../scripts/changes";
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

test("doctor runs only repository checks for prose and nothing without changes", () => {
    expect(changedGates([], "main")).toEqual([]);
    expect(join(changedGates(["docs/development.md", "README.md"], "main"))).toEqual(["quick --since main --fresh"]);
});

test("the default base is origin/main unless a branch starts from unpushed commits on main", async () => {
    const dir = await mkdtemp(joinPath(tmpdir(), "mythmeadow-base-"));
    const git = (...args: string[]) => gitIn(dir, ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args]);
    const commit = (message: string) => git("commit", "--quiet", "--allow-empty", "--message", message);
    try {
        git("init", "--quiet", "--initial-branch", "main");
        commit("first");
        expect(defaultBase(dir)).toBe("main");
        git("switch", "--quiet", "--create", "topic");
        commit("merged on the remote");
        git("update-ref", "refs/remotes/origin/main", "HEAD");
        expect(defaultBase(dir)).toBe("origin/main");
        git("switch", "--quiet", "main");
        commit("not pushed");
        expect(defaultBase(dir)).toBe("origin/main");
        git("switch", "--quiet", "topic");
        expect(defaultBase(dir)).toBe("main");
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test("site checks follow build inputs without pulling browser game tests into prose edits", () => {
    expect(join(changedGates(["docs/playing.md", "docs/images/home-farm.webp", "CHANGELOG.md"], "main")))
        .toEqual(["quick --since main --fresh", "site check"]);
    expect(join(changedGates(["site/src/routes/+page.svelte"], "main"))).toEqual(["check", "site check"]);
    const shared = join(changedGates(["src/domain/species.ts"], "main"));
    expect(shared).toContain("site check");
    expect(shared).toContain("test:e2e");
});

test.each(["src/domain/bell.ts", "src/domain/supper.ts", "src/domain/school.ts", "scripts/shot-spot.ts"])("%s selects the full save and co-op browser checks", path => {
    expect(join(changedGates([path], "main"))).toContain("test:e2e");
});

test("doctor --changed follows guide gates, rewrites the base and merges browser runs", () => {
    expect(join(changedGates(["docs/playing.md"], "dev"))).toContain("quick --since dev --fresh");
    const plan = join(changedGates(["scripts/character/kit_nordic.py"], "dev"));
    expect(plan.filter(gate => gate.startsWith("test:e2e"))).toHaveLength(1);
    // A full browser suite from one guide replaces focused runs from another.
    expect(join(changedGates(["src/game/actions.ts", "art/characters/linnea-fjord.json"], "main"))).toContain("test:e2e");
});

test("doctor --changed falls back to the default gates for code no guide claims", () => {
    const plan = join(changedGates(["src/server/unclaimed-module.ts"], "main"));
    expect(plan).toContain("bake:portraits --check");
    expect(plan.find(gate => gate.startsWith("test:e2e"))).toContain("first-play-budget");
});

test("doctor runs short gates first, never opens Blender and keeps planned order on ties", () => {
    for (const paths of [["src/server/unclaimed-module.ts"], ["scripts/character/kit_nordic.py", "src/game/actions.ts"]]) {
        const plan = changedGates(paths, "main");
        expect(plan[0]).toEqual(["check"]);
        expect(plan.some(([name]) => name === "build:avatar")).toBeFalse();
        const minutes = plan.map(([name]) => stageMinutes[name] ?? 0);
        expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    }
    expect(join(byCost([["test:e2e", "a"], ["unlisted"], ["check"], ["test:e2e", "b"]])))
        .toEqual(["check", "test:e2e a", "test:e2e b", "unlisted"]);
    // A recorded pass of the same command replaces the estimate. A focused browser run can be shorter than the unit suite.
    const recorded = new Map([["bun run test:e2e a", 20_000], ["bun run check", 90_000]]);
    expect(join(byCost([["check"], ["test:e2e", "a"], ["test:e2e", "b"]], recorded))).toEqual(["test:e2e a", "check", "test:e2e b"]);
});

test("the full check has one stage list, and CI skips local tools and unit workers", () => {
    expect(join(checkCommands(4, false)).slice(0, 3)).toEqual(["bun run typecheck", "bun run lint", "bun run lint:py"]);
    expect(checkCommands(4, false).at(-1)).toContain("--parallel=4");
    const ci = join(checkCommands(4, true));
    expect(ci.slice(0, -1)).toEqual(["bun run typecheck", "bun run lint"]);
    expect(ci.at(-1)).toStartWith("bun test --timeout 30000");
});

test("quick selects importers and disk-based rules, but integration owns broad checks", () => {
    expect(quickPlan([])).toEqual({ tests: [], deferred: [] });
    expect(quickPlan(["docs/checks/visual-check.md"]).tests)
        .toEqual(["src/tests/incremental-tools.test.ts", "src/tests/repo-rules.test.ts"]);
    const plan = quickPlan(["scripts/changes.ts", "README.md", "src/server/gone.ts", "bun.lock"]);
    expect(plan.tests).toContain("src/tests/project-tools.test.ts");
    expect(plan.tests).toContain("src/tests/repo-rules.test.ts");
    expect(plan.tests).not.toContain("src/tests/render/avatar-gait.test.ts");
    expect(plan.deferred).toEqual(["src/server/gone.ts (removed)", "bun.lock (outside TypeScript imports)"]);
    for (const path of ["src/server/gone.ts", "art/characters/meshes/x.mesh", "bun.lock", "tsconfig.json"]) {
        expect(quickPlan([path]).deferred).toHaveLength(1);
        expect(changedGates([path], "main")).toContainEqual(["check"]);
    }
});

test("doctor scopes individual browser edits but shared fixtures cover both projects", () => {
    expect(join(changedGates(["e2e/accessibility.e2e.ts"], "main"))).toEqual(["check", "test:e2e e2e/accessibility.e2e.ts"]);
    expect(join(changedGates(["e2e/shared-build.ts"], "main"))).toEqual(["check", "test:e2e"]);
    expect(join(changedGates(["src/tests/project-tools.test.ts"], "main"))).toEqual(["check"]);
});

test("resource profiles leave headroom and back off under load without disabling isolation", () => {
    expect(testResources("auto", 12, 0, false, false)).toEqual({ profile: "auto", units: 6, browsers: 2 });
    expect(testResources("auto", 12, 0, true, false)).toEqual({ profile: "auto", units: 4, browsers: 2 });
    expect(testResources("auto", 12, 10, true, false)).toEqual({ profile: "auto", units: 3, browsers: 1 });
    expect(testResources("auto", 12, 13, false, false)).toEqual({ profile: "auto", units: 3, browsers: 1 });
    expect(testResources("auto", 7, 0, false, false)).toEqual({ profile: "auto", units: 4, browsers: 2 });
    expect(testResources("auto", 7, 6, false, false)).toEqual({ profile: "auto", units: 2, browsers: 1 });
    expect(testResources("quiet", 12, 0, true, false)).toEqual({ profile: "quiet", units: 2, browsers: 1 });
    expect(testResources("auto", 12, 0, true, true)).toEqual({ profile: "quiet", units: 2, browsers: 1 });
    expect(testResources("unrestricted", 12, 14, true, true)).toEqual({ profile: "unrestricted", units: 12, browsers: 3 });
    expect(testEnv(testResources("auto", 1, 0, true, false)).RAYON_NUM_THREADS).toBe("1");
    expect(() => testResources("typo")).toThrow("MYTHMEADOW_TEST_PROFILE");
});

test("an explicit --jobs request never exceeds the host's browser budget", () => {
    const quiet = testResources("quiet", 12, 0, true, false);
    expect([1, 3, 4].map(jobs => jobBudget(jobs, quiet))).toEqual([1, 1, 1]);
    expect(jobBudget(4, testResources("auto", 12, 0, true, false))).toBe(2);
    expect(jobBudget(4, testResources("unrestricted", 12, 0))).toBe(4);
    expect(jobBudget(Number.NaN, quiet)).toBeNaN();
});

test.if(process.platform === "darwin")("one verification slot stays locked until its file descriptor closes", async () => {
    const dir = await mkdtemp(joinPath(tmpdir(), "mythmeadow-lock-"));
    const file = joinPath(dir, "test.lock");
    try {
        const owner = lockJob(file);
        try {
            expect(() => lockJob(file)).toThrow("Another Mythmeadow build or check");
        } finally {
            closeSync(owner);
        }
        closeSync(lockJob(file));
        expect(niceIncrement("quiet")).toBeGreaterThanOrEqual(niceIncrement("auto"));
        expect(niceIncrement("unrestricted")).toBe(0);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test("doctor times each gate and names failed and unfinished gates after the summary", () => {
    expect([formatDuration(400), formatDuration(42_000), formatDuration(543_000), formatDuration(3_900_000)])
        .toEqual(["0s", "42s", "9m 03s", "1h 05m"]);
    const text = summary([
        { label: "bun run check", result: "pass", ms: 48_000 },
        { label: "bun run test:e2e", result: "FAIL", ms: 540_000 },
        { label: "bun run bake:portraits --check", result: "not run" },
    ]);
    expect(text).toMatch(/bun run test:e2e\s+FAIL\s+9m 00s/);
    expect(text).toMatch(/Total\s+9m 48s/);
    expect(text).toContain("Automated: 1/3 gates passed.");
    const repeat = summary([{ label: "bun run check", result: "pass", ms: 48_000 }, { label: "bun run test:e2e", result: "reused" }]);
    expect(repeat).toMatch(/bun run test:e2e\s+reused\s+-/);
    expect(repeat).toContain("Automated: 2/2 gates passed (1 reused from an earlier pass on the same inputs).");
    expect(repeat).not.toContain("Not finished");
    expect(text).toContain("Failed: bun run test:e2e");
    expect(text).toContain("Not finished: bun run bake:portraits --check");
});

test("doctor warns only when the load average already exceeds the cores", () => {
    expect(loadWarning(12, 12)).toBeUndefined();
    expect(loadWarning(18.4, 12)).toContain("18.4 on 12 cores");
});

test("every guide declares gates that name package scripts", () => {
    const samples = ["art/characters/x.json", "src/game/x.ts", "e2e/first-play-budget.e2e.ts", "src/domain/regions/x.ts", "index.html"];
    const checks = matchingChecks(samples);
    expect(checks.map(check => check.name).sort()).toEqual(
        ["avatar-creature-art", "save-and-coop-check", "scene-perf-check", "site", "terrain-authoring", "visual-check"]);
    for (const check of checks) expect(check.gates.length).toBeGreaterThan(0);
    expect(() => changedGates(samples, "main")).not.toThrow();
});

test("a changed-only cast review selects looks by runtime file, and all looks after renderer changes", () => {
    const plan = castPlan([]);
    expect(changedPlan(plan, ["art/characters/meshes/linnea-boulevard-detail.webp"]).map(entry => entry.mesh))
        .toEqual(["linnea-boulevard"]);
    // A garment belongs to every look that wears its outfit, so each gallery entry of that outfit is reviewed.
    expect(new Set(changedPlan(plan, ["art/characters/parts/garments/jun-scout/scout-tunic.garment"]).map(entry => entry.mesh)))
        .toEqual(new Set(plan.map(entry => entry.mesh).filter(mesh => mesh === "jun-scout" || mesh.endsWith("-in-jun-scout"))));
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
        "103 /bin/zsh -c bun scripts/cast-review.ts", "104 vim scripts/doctor.ts", "105 bun scripts/scene-shot-soak.ts 30"].join("\n");
    expect(runningChecks(ps).map(line => line.split(" ")[0])).toEqual(["101", "102", "105"]);
});

test("the browser suite runs functional tests in parallel, then crowd tests and first-play budgets alone, each with its own output", () => {
    expect(phases(["--output", "out"])).toEqual([
        ["--project", "functional", "--workers", String(functionalWorkers), "--output", "out/functional"],
        ["--project", "crowd", "--workers", "1", "--output", "out/crowd"],
        ["--project", "first-play", "--workers", "1", "--output", "out/first-play"],
    ]);
    expect(phases(["--project", "functional", "--workers", "1"])).toEqual([["--project", "functional", "--workers", "1"]]);
    expect(phases(["--output=x"])[2]).toContain("x/first-play");
});

test("browser filters skip only empty projects and fail if none has any matches", () => {
    const filter = ["-g", "a title", "--output=x"];
    for (const project of ["functional", "crowd", "first-play"]) {
        const runs = phases(filter, args => {
            expect(args).toEqual(["-g", "a title"]);
            return new Set([project]);
        });
        expect(runs).toHaveLength(1);
        expect(runs[0]).toContain("x/" + project);
    }
    expect(phases(filter, () => new Set(["first-play", "functional"]))).toEqual([
        ["-g", "a title", "--project", "functional", "--workers", String(functionalWorkers), "--output", "x/functional"],
        ["-g", "a title", "--project", "first-play", "--workers", "1", "--output", "x/first-play"],
    ]);
    expect(() => phases(filter, () => new Set())).toThrow("No tests found");
    expect(phases(["--list", "missing"])).toEqual([["--list", "missing"]]);
});

test("the shared browser build reads back every URL with its text or byte type", async () => {
    const dir = await mkdtemp(joinPath(tmpdir(), "mythmeadow-shared-build-"));
    try {
        const files = new Map<string, string | Uint8Array<ArrayBuffer>>([
            ["/index.html", "<!doctype html>"], ["/assets/a b.wasm", new Uint8Array([0, 1, 255])]]);
        await writeBrowserFiles(dir, files);
        const built = await readBrowserFiles(dir);
        for (const [url, value] of files) expect(built.get(url)).toEqual(value);
        expect(built.get("/missing")).toBeUndefined();
        const cold = await readBrowserFiles(dir);
        await rm(joinPath(dir, "1.bin"));
        expect(built.get("/assets/a b.wasm")).toEqual(files.get("/assets/a b.wasm"));
        expect(cold.get("/index.html")).toBe(files.get("/index.html"));
        expect(() => cold.get("/assets/a b.wasm")).toThrow("ENOENT");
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
