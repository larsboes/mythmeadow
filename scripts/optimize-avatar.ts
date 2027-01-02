/** Search real offline exports, never the player wardrobe or runtime files. */
import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { castStudy, type Study } from "../src/client/render/avatar/avatar-cast";
import { readLook } from "../src/client/render/avatar/avatar-look-loader";
import { readPieces } from "../src/client/render/avatar/avatar-mesh-codec";
import { avatarFaces, paintFaces } from "../src/client/render/avatar/avatar-raster";
import { createTestRasterContext } from "../src/tests/render/raster-fixture";
import { buildLook, candidateFit, checkFit, hasClearancePair, type PoseFit } from "./build-avatar";
import type { MeshModule } from "./avatar-parts/committed";
import { controlLimits, savedControls, type Controls } from "./avatar-inputs";
import { startJob } from "./test-job";
import { castPlan } from "./cast-review";

type Row = { id: string; character: string; sheet: string; mesh: string };
type Result = Row & { controls: Controls; clearance: "passed" | "failed" | "not-covered" };
const size = 512;
const usage = "Usage: bun run optimize:avatar <look> | --evaluate";

/** Compare only against a sheet of the same cut, even when the Signature card changes. */
export function targets() {
    return castPlan([]).filter(row => row.sameOutfit)
        .map(({ character, sheet, mesh }) => ({ character, sheet, mesh }));
}

/** One bounded axis at a time; include the untouched source as a legitimate winner. */
export function variations({ kit }: PoseFit, baseline: Controls) {
    const axes: (keyof Controls)[] = ["jaw"];
    if (kit.some(part => part.binding === "skirt")) axes.push("width", "depth");
    if (kit.some(part => part.binding === "waves")) axes.push("sweep");
    const variants = [{ id: "original", controls: baseline }];
    if (Object.values(baseline).some(value => value !== 0)) variants.push({ id: "reset", controls: {} });
    for (const axis of axes) {
        for (const sign of [-1, 1]) {
            const value = sign * controlLimits[axis];
            if (value !== baseline[axis]) variants.push({ id: axis + (sign < 0 ? "-low" : "-high"),
                controls: { ...baseline, [axis]: value } });
        }
    }
    return variants;
}

/** Capture the game raster's vertex colors and visible material masks at fixed orthographic angles. */
async function raster(dir: string, { kit, style }: PoseFit) {
    await mkdir(dir, { recursive: true });
    const parts = kit.filter(part => !part.wear || part.wear(style));
    const faces = avatarFaces(parts);
    const masks = avatarFaces(parts.map(part => ({ ...part, vertexColors: part.paintMasks! })));
    const { ctx, readOutput } = createTestRasterContext(size, size);
    for (const [view, yaw] of [0, Math.PI / 2, Math.PI].entries()) {
        for (const [layer, surface] of [["rgb", faces], ["mask", masks]] as const) {
            paintFaces(ctx, surface, { yaw, tilt: 0, center: 1.8, zoom: .5 }, undefined, { supersample: 1 });
            const image = readOutput()!;
            await Bun.write(join(dir, `${view}-${layer}.rgba`), image.data);
        }
    }
}

async function trial(root: string, study: Study, id: string, controls: Controls) {
    const candidate = join(root, id);
    const dir = join(candidate, study.key);
    await buildLook(dir, study, "trial", controls);
    const module: MeshModule = await import(resolve(dir, study.key + ".ts"));
    const fit = candidateFit(study, await readPieces(module));
    await raster(candidate, fit);
    let clearance: Result["clearance"] = "not-covered";
    if (hasClearancePair(fit)) {
        try {
            await checkFit(dir, fit);
            clearance = "passed";
        } catch (error) {
            // A known collision rejects this candidate. Missing evidence is a broken tool, not a bad fit.
            const report = Bun.file(join(dir, "clearance.json"));
            if (!await report.exists() || (await report.json()).passed !== false) throw error;
            clearance = "failed";
        }
    }
    console.info(`${id}: clearance ${clearance}`);
    return { fit, result: { id, controls, clearance } };
}

async function optimize(root: string, study: Study, row: Omit<Row, "id">) {
    const baseline = await savedControls(study.key);
    const first = await trial(root, study, "original", baseline);
    const results: Result[] = [{ ...row, ...first.result }];
    for (const { id, controls } of variations(first.fit, baseline).slice(1)) {
        const { result } = await trial(root, study, id, controls);
        results.push({ ...row, ...result });
    }
    return results;
}

async function evaluate(root: string) {
    const rows: Row[] = [];
    const cards = targets();
    if (new Set(cards.map(row => row.character)).size < 2) throw new Error("Evaluation needs multiple characters.");
    for (const row of cards) {
        const study = castStudy(row.mesh)!;
        const fit = candidateFit(study, await readLook(await study.load()));
        await raster(join(root, study.key), fit);
        rows.push({ ...row, id: study.key });
    }
    return rows;
}

if (import.meta.main) {
    const { values, positionals } = parseArgs({ args: process.argv.slice(2), allowPositionals: true,
        options: { evaluate: { type: "boolean" }, help: { type: "boolean" } } });
    if (values.help) {
        console.info(usage + "\nMatching originals: " + targets().map(row => row.mesh).join(", "));
        process.exit(0);
    }
    const row = targets().find(row => row.mesh === positionals[0]);
    if (values.evaluate ? positionals.length : positionals.length !== 1 || !row) {
        throw new Error(usage + ". Use --help for looks with matching original sheets.");
    }
    startJob("background");
    await mkdir("avatar-review", { recursive: true });
    const root = await mkdtemp("avatar-review/optimize-");
    console.info(`Review directory: ${resolve(root)}`);
    const rows = values.evaluate ? await evaluate(root) : await optimize(root, castStudy(row!.mesh)!, row!);
    await Bun.write(join(root, "plan.json"), JSON.stringify({ size, rows, limits: controlLimits, evaluate: !!values.evaluate }, null, 2));
    const score = Bun.spawn(["uv", "run", "scripts/score-avatars.py", root], {
        stdout: "inherit", stderr: "inherit",
    });
    if (await score.exited !== 0) throw new Error(`No recommendation. Inspect ${root}`);
}
