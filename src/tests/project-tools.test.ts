import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { targets, variations } from "../../scripts/optimize-avatar";
import { avatarJobs, buildBatch, buildLook, candidateFit, hasClearancePair, type PoseFit } from "../../scripts/build-avatar";
import { controlLimits, readControls, readInputs } from "../../scripts/avatar-inputs";
import { lookChecks, lookKey, moduleClosure } from "../../scripts/look-checks";
import type { PieceTable } from "../client/render/avatar/avatar-study";
import { bindings } from "../client/render/avatar/avatar-rig";
import { readLook } from "../client/render/avatar/avatar-look-loader";
import { gallery } from "../../scripts/cast-gallery";
import { castPlan } from "../../scripts/cast-review";
import { changedGates } from "../../scripts/doctor";
import { cast, offeredCast, piecesFor } from "../client/render/avatar/avatar-cast";
import { signatureFor } from "../client/render/avatar/avatar-signatures";
import { outfitsFor } from "../client/views/lookbook";
import { characters } from "../domain/characters";

test("the cast book covers every card and every enabled Studio mesh without duplicating Studio rows", () => {
    const plan = castPlan([]);
    expect(new Set(plan.map(row => row.id)).size).toBe(plan.length);
    for (const [index, { name }] of characters.entries()) {
        const rows = plan.filter(row => row.character === name);
        expect(rows.filter(row => row.choice.select?.source === "card").map(row => row.title))
            .toEqual(outfitsFor(index).map(card => card.name));
        const meshes = rows.map(row => row.mesh);
        const enabled = offeredCast.filter(row => row.character === name).map(row => row.key);
        expect([...new Set(meshes)].sort()).toEqual(enabled.sort());
        for (const row of rows) {
            const { appearance, select } = row.choice;
            expect(signatureFor(appearance, select.style)).toBe(row.mesh);
            expect(existsSync(join(import.meta.dirname, "../../art/characters/archive/illustrated", row.sheet))).toBeTrue();
            if (select.source === "studio") expect(meshes.filter(key => key === row.mesh)).toHaveLength(1);
        }
    }
});

test("a focused gallery rejects unknown names and identifies failed rows without broken evidence links", () => {
    expect(() => castPlan(["unknown"])).toThrow("Unknown character");
    const plan = castPlan(["KIT", "kit"]);
    expect(plan.every(row => row.character === "Kit")).toBeTrue();
    const { choice, ...row } = plan[0]!;
    const html = gallery([{ ...row, source: choice.select.source, error: "bad <img>" }], plan.length);
    expect(html).toContain("bad &lt;img&gt;");
    expect(html).toContain(`0 of ${plan.length} captured`);
    expect(html).not.toContain("motion.webm");
    expect(html).not.toContain("evidence.json");
});

test("avatar checks scale to the host without changing writes or overriding --jobs", () => {
    expect([1, 4, 6, 12, 32].map(cores => avatarJobs("check", undefined, cores, false))).toEqual([1, 1, 2, 4, 4]);
    expect(avatarJobs("check", undefined, 12, true)).toBe(1);
    expect(avatarJobs("check", "2", 12, true)).toBe(2);
    for (const mode of ["trial", "fit", "write"] as const) expect(avatarJobs(mode, undefined, 12)).toBe(1);
    expect(avatarJobs("check", "1", 12)).toBe(1);
    expect(avatarJobs("trial", "3", 4)).toBe(3);
    expect(() => avatarJobs("check", "0")).toThrow("--jobs");
});

test("avatar jobs bound concurrency, run each cut once and wait for active jobs on failure", async () => {
    const studies = cast.slice(0, 5);
    const started: string[] = [];
    let active = 0, peak = 0;
    for (const jobs of [0, -1, 1.5, NaN, 5]) {
        await expect(buildBatch(studies, jobs, async row => { started.push(row.key); })).rejects.toThrow("--jobs");
    }
    await buildBatch(studies, 2, async row => {
        started.push(row.key);
        peak = Math.max(peak, ++active);
        await Promise.resolve();
        active--;
    });
    expect(peak).toBe(2);
    expect(started).toEqual(studies.map(row => row.key));
    started.length = 0;
    let finished = false;
    await expect(buildBatch(studies, 2, async row => {
        started.push(row.key);
        if (row === studies[0]) throw new Error("failed export");
        await Promise.resolve();
        finished = true;
    })).rejects.toThrow("failed export");
    expect(started).toHaveLength(2);
    expect(finished).toBeTrue();
});

test("the avatar CLI lists the current registry without launching Blender", () => {
    const cli = Bun.spawnSync([process.execPath, "scripts/build-avatar.ts", "--help"], {
        cwd: join(import.meta.dirname, "../.."),
    });
    expect(cli.exitCode).toBe(0);
    expect(cli.stdout.toString()).toContain(cast.map(row => row.key).join(", "));
    expect(cli.stdout.toString()).toContain("--trial");
});

test.each(characters.map(row => row.name))("Blender checks %s’s sleeve attachments, independent hair, coats and skirts using the intended Studio cut and all leg options", async name => {
    for (const study of cast.filter(row => row.character === name)) {
        const encoded = await readLook(await study.load());
        // Compare with the rig and recipe, not a second invocation of the decoder under test.
        const pieces: PieceTable = study.pieces;
        const panels = Object.keys(piecesFor(Object.keys(pieces))!);
        const expected = [...bindings, ...("skirt" in encoded ? ["skirt" as const] : []),
            ...panels.map(panel => pieces[panel]!.binding)];
        const plan = candidateFit(study, encoded);
        expectVariations(plan);
        expect(plan.kit.some(part => part.panel === "sleeves"), study.key).toBe("sleeves" in study.pieces);
        // Only these legacy exports have neither an attachment check nor a clearance pair.
        expect(hasClearancePair(plan), study.key).toBe(study.key !== "kit-evening" && study.key !== "mira-study");
        expect(() => candidateFit(study, { ...encoded, unexpected: new Uint8Array() })).toThrow("expected bound panels");
        expect(study.fits(plan.style)).toBeTrue();
        expect(plan.kit.map(part => part.binding), study.key).toEqual(expected);
        if ("sleeves" in study.pieces && "blouse" in study.pieces) {
            expect(plan.kit.some(part => part.panel === "blouse")).toBeTrue();
        }
    }
});

// Validate optimizer choices before releasing the kit. Do not retain decoded models across tests.
function expectVariations(fit: PoseFit) {
    const plan = variations(fit, {});
    expect(plan[0]).toEqual({ id: "original", controls: {} });
    expect(new Set(plan.map(row => row.id)).size).toBe(plan.length);
    for (const { controls } of plan.slice(1)) {
        expect(Object.keys(readControls(controls))).toHaveLength(1);
        const binding = controls.sweep ? "waves" : controls.jaw ? "body" : "skirt";
        expect(fit.kit.some(part => part.binding === binding)).toBeTrue();
    }
    const baseline = { jaw: controlLimits.jaw };
    const revised = variations(fit, baseline);
    expect(revised[0]!.controls).toEqual(baseline);
    expect(revised[1]).toEqual({ id: "reset", controls: {} });
    expect(revised.some(row => row.id === "jaw-high")).toBeFalse();
}

test("the optimizer rejects invalid controls and cannot substitute a signature for a Studio outfit", async () => {
    await expect(buildLook("unused", cast[0]!, "write", { jaw: Infinity })).rejects.toThrow("trial-only");
    const sheets = targets();
    expect(sheets.map(row => row.mesh)).toEqual(castPlan([])
        .filter(row => row.sameOutfit).map(row => row.mesh));
    expect(sheets.filter(row => row.character === "Mira").map(row => row.mesh).sort())
        .toEqual(["mira-festival", "mira-study"]);
    expect(sheets.some(({ mesh }) => mesh === "mira-promenade")).toBeFalse();
    for (const invalid of [{ sweep: Infinity }, { jaw: -1 }, { unknown: 0 }, [], null, { depth: "1" }]) {
        expect(() => readControls(invalid)).toThrow();
    }
});

test("doctor verifies generated assets without rewriting them and keeps the budget for shared changes", () => {
    const steps = changedGates(["scripts/score-avatars.py", "src/game/actions.ts", "src/server/build-browser.ts"], "main");
    expect(steps).toContainEqual(["check"]);
    expect(steps).toContainEqual(["bake:portraits", "--check"]);
    expect(steps).toContainEqual(["test:avatar-tools"]);
    expect(steps).toContainEqual(["build:avatar", "--check", "--since", "main"]);
    expect(steps.filter(([name]) => name === "test:e2e")).toEqual([["test:e2e"]]);
    expect(changedGates(["src/server/build-browser.ts"], "main").find(([name]) => name === "test:e2e"))
        .toContain("first-play-budget");
});

test("a mesh check reuses a look only on the same recorded inputs, runtime files and check code", async () => {
    const closure = moduleClosure("scripts/build-avatar.ts");
    expect(closure).toContain("scripts/build-avatar.ts");
    expect(closure).toContain("src/client/render/avatar/avatar-cast.ts");
    expect(closure.some(path => path.startsWith("art/characters/meshes/"))).toBeFalse();
    const study = cast.find(row => row.key === "kit-survey")!;
    const record = await readInputs();
    const key = await lookKey(study, record, "tools-a");
    expect(key).toBeString();
    expect(await lookKey(study, record, "tools-b")).not.toBe(key);
    const entry = record[study.key]!;
    expect(await lookKey(study, { ...record, [study.key]: { ...entry, inputs: "0".repeat(16) } }, "tools-a")).toBeUndefined();
    expect(await lookKey(study, { ...record, [study.key]: { ...entry, outputs: "0".repeat(16) } }, "tools-a")).toBeUndefined();
    expect(await lookKey(study, {}, "tools-a")).toBeUndefined();

    const dir = await mkdtemp(join(tmpdir(), "mythmeadow-looks-"));
    try {
        const file = join(dir, "looks.json");
        const checks = await lookChecks({ file, blender: "Blender test" });
        expect(await checks.passed([study])).toEqual(new Set());
        expect(await checks.save([{ study, ms: 7000 }])).toBe(1);
        expect(await (await lookChecks({ file, blender: "Blender test" })).passed([study])).toEqual(new Set([study.key]));
        expect(await (await lookChecks({ file, blender: "Blender test", fresh: true })).passed([study])).toEqual(new Set());
        expect(await (await lookChecks({ file, blender: "Blender upgrade" })).passed([study])).toEqual(new Set());
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});