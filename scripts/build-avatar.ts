/**
 * Generate fitted looks in Blender. `--help` lists the modes.
 *
 * A build writes the part files of whole outfits (avatar-parts/): one export per body that wears the outfit, then the
 * garments, the own parts of each look that wears it and, with Wayfarer, the shared shoes.
 */
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { cast, type Study } from "../src/client/render/avatar/avatar-cast";
import { loadLook, readLook } from "../src/client/render/avatar/avatar-look-loader";
import { lookRequest, readControls, savedControls, type Controls } from "./avatar-controls";
import { candidateFit, checkFit, hasClearancePair, weighKit, type PoseFit } from "./avatar-fit";
import { readPackedPieces } from "./avatar-mesh-encoder";
import { buildGarments } from "./avatar-parts/build-garments";
import { buildLook, pruneShapes, shapeStore } from "./avatar-parts/build-looks";
import { buildShoes, shoeLook } from "./avatar-parts/build-shoes";
import { patternOf, patterns, studyFor, wornLooks } from "./avatar-parts/cast-files";
import { exportParts, exportsFor } from "./avatar-parts/exports";
import { blender } from "./blender";
import { startJob } from "./test-job";
import { jobBudget } from "./test-resources";

const maxJobs = 4;

/** Each Blender process also uses threads, so the default leaves room for them. */
export function avatarJobs(requested?: string, cores = availableParallelism(),
    serial = process.platform === "darwin" && process.env.MYTHMEADOW_TEST_PROFILE !== "unrestricted") {
    const jobs = requested === undefined ? serial ? 1 : Math.min(maxJobs, Math.max(1, Math.floor(cores / 3))) : Number(requested);
    validateJobs(jobs);
    return jobs;
}

function validateJobs(jobs: number) {
    if (!Number.isInteger(jobs) || jobs < 1 || jobs > maxJobs) {
        throw new Error(`--jobs must be an integer from 1 to ${maxJobs}`);
    }
}

/** Run keyed jobs with bounded concurrency. Each look owns its output folder. Drain running jobs on error before returning to the caller. */
export async function buildBatch<T extends { key: string }>(studies: readonly T[], jobs: number, run: (study: T) => Promise<void>) {
    validateJobs(jobs);
    const queue = studies.values();
    let stopped = false;
    async function worker() {
        for (const study of queue) {
            if (stopped) return;
            try {
                await run(study);
            } catch (error) {
                stopped = true;
                throw new Error(`${study.key}: ${error}`, { cause: error });
            }
        }
    }
    const results = await Promise.allSettled(Array.from({ length: Math.min(jobs, studies.length) }, worker));
    const failed = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
    if (failed.length) throw new AggregateError(failed, failed.join("\n"));
}

/**
 * Generate one candidate under `dir`, never a runtime file, and validate it against its own Studio row. `override`
 * replaces the saved fit controls. The kit carries the skin weights that its part files would hold.
 */
export async function buildTrial(dir: string, study: Study, override?: Controls): Promise<PoseFit> {
    const name = study.key, values = override ? readControls(override) : await savedControls(name);
    await mkdir(dir, { recursive: true });
    for (const [file, body] of Object.entries(lookRequest(study, values))) {
        await Bun.write(join(dir, `${file}.json`), JSON.stringify(body));
    }
    await blender("character/generate.py", dir, "--check");
    await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
    const { pieces } = await import(resolve(dir, `${name}.ts`)) as { pieces: readonly string[] };
    const packed = readPackedPieces(await Bun.file(join(dir, `${name}.packed`)).bytes());
    const look = Object.fromEntries(pieces.map((piece, i) => [piece, packed[i]!]));
    return weighKit(candidateFit(study, look), look);
}

/** Check looks in motion and name every failure at the end. A failed look and a trial keep their folder. */
async function checkLooks(root: string, studies: readonly Study[], jobs: number, trial: boolean) {
    const failures: string[] = [];
    let completed = 0;
    await blender("character/test_fit.py");
    await buildBatch(studies, jobs, async study => {
        const dir = join(root, study.key), module = await (trial ? undefined : study.load());
        const fit = module ? { ...candidateFit(study, await readLook(module)), kit: await loadLook(module) } : await buildTrial(dir, study);
        let result = "passed";
        if (!hasClearancePair(fit)) result = "no motion pair or sleeve attachment, so no clearance test ran. Inspect it in motion";
        else {
            await mkdir(dir, { recursive: true });
            try {
                await checkFit(dir, fit);
                if (!trial) await rm(dir, { recursive: true });
            } catch (error) {
                console.error(study.key, error);
                failures.push(study.key);
                result = "failed";
            }
        }
        console.info(`Checked ${++completed}/${studies.length} ${study.key}: ${result}.`);
    });
    if (failures.length) throw new Error(`Garment clearance failed: ${failures.join(", ")}. Inspect ${root}`);
}

/** Write the part files of these outfits. An export that `root` already holds is not repeated. */
async function writeOutfits(root: string, outfits: readonly string[], jobs: number) {
    const done = (key: string) => Bun.file(join(root, key, "done"));
    const open = [];
    for (const row of outfits.flatMap(exportsFor)) if (!await done(row.key).exists()) open.push(row);
    console.info(`${open.length} exports to run.`);
    let completed = 0;
    await buildBatch(open, jobs, async row => {
        await exportParts(root, row);
        await Bun.write(done(row.key), "");
        console.info(`Exported ${++completed}/${open.length}: ${row.key}`);
    });
    // No runtime file changes before every export has passed.
    const stored = shapeStore(), characters = new Set<string>();
    for (const outfit of outfits) {
        await buildGarments(root, outfit);
        for (const look of [studyFor(outfit), ...wornLooks(outfit)]) {
            await buildLook(root, look, stored);
            characters.add(look.character);
        }
    }
    await pruneShapes(characters);
    if (outfits.includes(shoeLook)) await buildShoes(root);
}

async function main() {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        trial: { type: "boolean" }, fit: { type: "boolean" }, only: { type: "string", multiple: true },
        jobs: { type: "string" }, from: { type: "string" }, keep: { type: "boolean" }, help: { type: "boolean" },
    } });
    const usage = "Usage: bun run build:avatar [--trial | --fit | --from folder] [--keep] [--jobs N] [--only look]...";
    if (values.help) {
        console.info([usage, "No mode flag: write the part files of the selected outfits, with every look that wears them.",
            "  Review the result with git status. A file that only drifts in paint keeps its bytes.",
            "--trial: generate and check candidates under avatar-review only.",
            "--fit: check motion pairs in the checked-in looks without generating assets.",
            "--from folder: continue a stopped build. Its finished exports are not repeated.",
            "--keep: keep the exports of a finished build. A stopped build, a failed check and a trial always stay.",
            `--jobs N: run up to N Blender jobs at once (1–${maxJobs}). Default here: ${avatarJobs()}.`,
            "Repeat --only for each look: " + cast.map(row => row.key).join(", ")].join("\n"));
        return;
    }
    if ([values.trial, values.fit, values.from !== undefined].filter(Boolean).length > 1) throw new Error(usage);
    // Validate the entire selection before opening Blender or overwriting a runtime file.
    const selected = values.only?.map(studyFor);
    startJob("background");
    const jobs = jobBudget(avatarJobs(values.jobs));
    await mkdir("avatar-review", { recursive: true });
    const root = values.from ?? await mkdtemp("avatar-review/build-");
    console.info(`Build folder: ${root}. Up to ${jobs} Blender ${jobs === 1 ? "job" : "jobs"}.`);
    if (values.trial || values.fit) return checkLooks(root, selected ?? cast, jobs, Boolean(values.trial));
    await writeOutfits(root, selected ? [...new Set(selected.map(patternOf))] : patterns(), jobs);
    if (!values.keep) await rm(root, { recursive: true });
}

if (import.meta.main) await main();
