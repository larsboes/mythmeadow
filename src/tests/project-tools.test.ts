import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { targets, variations } from "../../scripts/optimize-avatar";
import { buildBatch, buildLook, candidateFit, hasClearancePair } from "../../scripts/build-avatar";
import { controlLimits, readControls } from "../../scripts/avatar-inputs";
import { decodeLook } from "../client/render/avatar/avatar-mesh-codec";
import { gallery } from "../../scripts/cast-gallery";
import { castPlan } from "../../scripts/cast-review";
import { gates } from "../../scripts/doctor";
import { cast, castEnabled, offeredCast } from "../client/render/avatar/avatar-cast";
import { signatureFor } from "../client/render/avatar/avatar-signatures";
import { outfitsFor } from "../client/views/lookbook";
import { characters } from "../domain/characters";

test("the cast book covers every card and every enabled Studio mesh without duplicating Studio rows", () => {
    const plan = castPlan([]);
    expect(new Set(plan.map(row => row.id)).size).toBe(plan.length);
    for (const { name } of characters) {
        const rows = plan.filter(row => row.character === name);
        expect(rows.filter(row => row.choice.select?.source === "card").map(row => row.title))
            .toEqual(outfitsFor(name).map(card => card.name));
        const meshes = rows.filter(row => row.fitted).map(row => row.mesh);
        const enabled = offeredCast.filter(row => row.character === name && castEnabled(name)).map(row => row.key);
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

// Decodes every fitted look, so the time grows with the cast: 4.3 s serially and past Bun's 5 s
// default under `bun test --parallel` on 2026-12-16 (113 looks). The timeout only stops a hung test.
const CAST_DECODE_TIMEOUT_MS = 30_000;

test("Blender checks sleeve attachments, independent hair, coats and skirts using the intended Studio cut and all leg options", async () => {
    for (const study of cast) {
        const { default: encoded } = await study.load();
        const bindings = decodeLook(encoded).map(part => part.binding);
        const plan = candidateFit(study, encoded);
        const sleeves = "pattern" in study ? "sleeves" in study.pieces : study.key.startsWith("linnea-") || ["mei-tea", "mei-pearl", "mei-camellia", "mei-terrace",
            "mira-inlet", "mira-cloud", "mira-orchid", "kit-sound", "kit-poppy", "mei-gallery", "kit-harbour", "jun-coast", "ren-sunday", "rowan-linen",
            "jun-scout", "ren-orchard", "rowan-keeper", "mei-faire", "mira-creekside", "mira-chic", "mira-wayfarer"].includes(study.key);
        if (sleeves) expect(plan.kit.some(part => part.panel === "sleeves")).toBeTrue();
        expect(hasClearancePair(plan)).toBe(sleeves || bindings.includes("skirt") ||
            bindings.includes("coat") || bindings.includes("waves") || bindings.includes("bag"));
        if (typeof encoded === "string") throw new Error(`Missing motion groups: ${study.key}`);
        expect(() => candidateFit(study, { ...encoded, unexpected: "" })).toThrow("expected bound panels");
        expect(study.fits(plan.style)).toBeTrue();
        expect(plan.kit.map(part => part.binding).filter(binding => binding !== "body"))
            .toEqual(bindings.filter(binding => binding !== "body"));
        if ("sleeves" in study.pieces && "blouse" in study.pieces) {
            expect(plan.kit.some(part => part.panel === "blouse")).toBeTrue();
        }
    }
}, CAST_DECODE_TIMEOUT_MS);

test("the optimizer rejects invalid controls and cannot substitute a signature for a Studio outfit", async () => {
    await expect(buildLook("unused", cast[0]!, "write", { jaw: Infinity })).rejects.toThrow("trial-only");
    const sheets = targets();
    expect(sheets.map(row => row.mesh)).toEqual(castPlan([])
        .filter(row => row.fitted && row.sameOutfit).map(row => row.mesh));
    expect(sheets.filter(row => row.character === "Mira").map(row => row.mesh).sort())
        .toEqual(castEnabled("Mira") ? ["mira-festival", "mira-study"] : []);
    expect(sheets.some(({ mesh }) => mesh === "mira-promenade")).toBeFalse();
    for (const invalid of [{ sweep: Infinity }, { jaw: -1 }, { unknown: 0 }, [], null, { depth: "1" }]) {
        expect(() => readControls(invalid)).toThrow();
    }
    for (const study of cast) {
        const fit = candidateFit(study, (await study.load()).default);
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
});

test("doctor checks generated assets without rewriting them and keeps the budget in both plans", () => {
    for (const full of [false, true]) {
        const steps = gates(full);
        expect(steps).toContainEqual(["check"]);
        expect(steps).toContainEqual(["bake:portraits", "--check"]);
        if (full) {
            expect(steps).toContainEqual(["test:avatar-tools"]);
            expect(steps).toContainEqual(["build:avatar", "--check"]);
        }
        const browser = steps.filter(([name]) => name === "test:e2e");
        expect(browser).toHaveLength(1);
        if (full) expect(browser[0]).toEqual(["test:e2e"]);
        else expect(browser[0]).toContain("first-play-budget");
    }
});
