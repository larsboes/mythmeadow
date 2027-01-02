import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { lookChecks } from "./look-checks";
import { startJob } from "./test-job";
import { jobBudget } from "./test-resources";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { defaultWardrobe, type Wardrobe } from "../src/domain/characters";
import { limit, steps } from "../src/domain/tailoring";
import { fitJoints, tailorFigure } from "../src/client/render/avatar/avatar-tailoring";
import { decodeLook, readPieces, type BoundLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { decodeMeshFile } from "../src/client/render/avatar/avatar-mesh-file";
import { encodeMeshFile, readPackedPieces } from "./avatar-mesh-encoder";
import { cast, castStudy, fittedLook, type Study } from "../src/client/render/avatar/avatar-cast";
import { meshModule, type MeshModule } from "./avatar-parts/committed";
import type { FittedMesh } from "../src/client/render/avatar/avatar-study";
import { faceCount, vertexCount } from "../src/client/render/mesh";
import { bindings, poseAvatar, type RigJoints, type RigPose } from "../src/client/render/avatar/avatar-rig";
import {
    changedLooks, lookOutputs, lookRequest, outputDigest, readControls, readInputs, rebuiltSince, recordLook, savedControls, writeInputs,
    type Controls, type InputRecord,
} from "./avatar-inputs";

/** Keep the Blender source and manifest for inspection. Never write into a released signature. */
export async function blender(script: string, ...args: string[]) {
    const process = Bun.spawn(["blender", "-b", "--factory-startup", "--offline-mode", "--disable-autoexec",
        "--python-exit-code", "1", "--python", `scripts/${script}`, "--", ...args], {
        stdout: "inherit", stderr: "inherit",
    });
    if (await process.exited !== 0) throw new Error(`Blender failed in ${script}`);
}

/** Run a Blender script, through the input tracer when a trace path is given. The trace lists every repository file the output can depend on. */
const run = (trace: string | undefined, script: string, ...args: string[]) =>
    trace ? blender("character/trace_inputs.py", trace, `scripts/${script}`, ...args) : blender(script, ...args);

/** A validated Studio selection and its complete decoded panel set. */
export type PoseFit = { study: Study; style: Wardrobe; kit: FittedMesh[] };

/** Verify the candidate against its own Studio row, even before a runtime mesh exists. */
export function candidateFit(study: Study, encoded: BoundLook): PoseFit {
    const core = new Set<string>([...bindings, "skirt"]);
    const panels = Object.keys(encoded).filter(key => !core.has(key)).sort();
    const expected = Object.keys(study.pieces).sort();
    if (panels.length !== expected.length || panels.some((p, i) => p !== expected[i])) {
        throw new Error(`${study.key}: expected bound panels [${expected}], got [${panels}]`);
    }
    const style = { ...defaultWardrobe };
    study.dress(style);
    if (fittedLook(study.character, style) !== study.key) {
        throw new Error(`${study.key}: Studio preset selects another cut`);
    }
    const kit = decodeLook(encoded);
    for (const part of kit) {
        const { vertices, normals, detailUVs, faces } = part;
        const count = vertexCount(part);
        if (!count || !faces.length || normals?.length !== vertices.length ||
            !normals.every(Number.isFinite) || detailUVs?.length !== 2 * count || faces.some(i => i >= count)) {
            throw new Error(`${study.key}: invalid geometry, normals or UVs on ${part.panel ?? part.binding}`);
        }
    }
    return { study, style, kit };
}

// Rowan's shirt shares the body mesh. The other sleeve heads meet separate garment panels.
const sleeveAnchors: Partial<Record<Study["key"], FittedMesh["panel"] | "body">> = {
    "linnea-coastal": "blouse",
    "linnea-stockholm": "jacket",
    "linnea-fjord": "tunic", "linnea-boulevard": "trench", "linnea-tweed": "jacket",
    "linnea-midsummer": "blouse",
    "linnea-breeze": "tunic",
    "linnea-riviera": "blouse",
    "linnea-rose": "jacket",
    "linnea-islands": "blouse",
    "mei-tea": "blouse",
    "mei-pearl": "tunic",
    "mei-camellia": "jacket",
    "mei-terrace": "blouse",
    "kit-sound": "blouse",
    "kit-poppy": "blouse",
    "mira-inlet": "blouse",
    "mira-cloud": "tunic",
    "mira-orchid": "jacket",
    "jun-chic": "trench", "ren-chic": "trench", "rowan-chic": "trench",
    "rowan-ridge": "jacket", "jun-rambler": "tunic", "ren-promenade": "jacket", "rowan-aviator": "jacket",
    "jun-coast": "blouse", "ren-sunday": "blouse", "rowan-linen": "blouse",
    "mei-gallery": "blouse", "kit-harbour": "blouse",
    "mira-wayfarer": "blouse", "mira-creekside": "blouse", "mira-chic": "trench",
    "mei-faire": "blouse", "jun-scout": "tunic", "ren-orchard": "jacket", "rowan-keeper": "body",
};

// These transfers have separate sleeve groups even when the original had none to check.
const sharedAnchors: typeof sleeveAnchors = {
    ...sleeveAnchors, "mira-study": "blouse", "kit-survey": "vest", "mei-archivist": "bodice",
};

function anchor(study: Study) {
    return "pattern" in study ? sharedAnchors[study.pattern] : sleeveAnchors[study.key];
}

/** Check both surfaces that must stay apart and sleeve seams that must stay joined. */
export function hasClearancePair({ kit, study }: PoseFit) {
    return !!anchor(study) || kit.some(part => part.binding === "skirt" || part.binding === "coat" ||
        part.binding === "waves" || part.binding === "bag");
}

/** A rig that poses fitted parts. The default is the game's formula rig. */
export type Poser = (parts: FittedMesh[], pose: RigPose, joints: RigJoints) => FittedMesh[];

/** Pose the verified export with the actual game rig, then check triangle intersections in Blender. */
export async function checkFit(dir: string, { study, kit: parts, style: base }: PoseFit, pose: Poser = poseAvatar) {
    const sleeveAnchor = anchor(study);
    // Keep both leg options, even when only one is visible.
    const kit = parts.filter(({ binding, panel }) => binding !== "body" || (panel ?? binding) === sleeveAnchor);
    const { key: name, recipe: { joints } } = study;
    console.info(`Checking garment clearance: ${name} in ${dir}`);
    const poses: RigPose[] = ["rest", "poised", "heroic", ...gaitFrames.flatMap(frame =>
        [gaitPose("walk", frame), gaitPose("run", frame)])];
    const topology = kit.map(part => ({ binding: part.binding, panel: part.panel, count: vertexCount(part),
        faces: Array.from({ length: faceCount(part) }, (_, i) => Array.from(part.faces.subarray(3 * i, 3 * i + 3))) }));
    const max = steps.indexOf(limit), min = steps.indexOf(-limit);
    const fits = {
        original: {},
        full: { stature: max, legs: max, build: max, shoulders: max, hips: max, waist: max,
            flare: max, hem: max, pleats: max, hairLength: max, volume: max },
        slim: { stature: min, legs: min, build: min, shoulders: min, hips: min, waist: min,
            flare: min, hem: min, pleats: min, hairLength: min, volume: min },
        wide: { stature: min, legs: max, build: min, shoulders: min, hips: max, waist: min,
            flare: max, hem: min, pleats: min, hairLength: max, volume: min },
        long: { stature: max, legs: min, build: max, shoulders: max, hips: min, waist: max,
            flare: min, hem: max, pleats: max, hairLength: max, volume: max },
    };
    const samples = [];
    for (const [label, fit] of Object.entries(fits)) {
        const style = { ...base, ...fit };
        const groups = tailorFigure(study, kit, style);
        const pivots = fitJoints(joints, style);
        for (const rigPose of poses) {
            const sample = label + "-" + rigPose;
            const posed = pose(groups, rigPose, pivots);
            const vertices = new Float32Array(posed.reduce((sum, mesh) => sum + mesh.vertices.length, 0));
            let at = 0;
            for (const mesh of posed) {
                vertices.set(mesh.vertices, at);
                at += mesh.vertices.length;
            }
            await Bun.write(join(dir, sample + ".bin"), vertices);
            samples.push(sample);
        }
    }
    await Bun.write(join(dir, "fit.json"), JSON.stringify({ name, topology, poses: samples, sleeveAnchor }));
    await blender("character/check_fit.py", dir);
}

const maxJobs = 4;
type Mode = "trial" | "check" | "fit" | "write";

/** Only verification defaults to parallel Blender jobs. Each Blender process also uses threads. */
export function avatarJobs(mode: Mode, requested?: string, cores = availableParallelism(),
    serial = process.platform === "darwin" && process.env.MYTHMEADOW_TEST_PROFILE !== "unrestricted") {
    const automatic = mode === "check" && !serial ? Math.min(maxJobs, Math.max(1, Math.floor(cores / 3))) : 1;
    const jobs = requested === undefined ? automatic : Number(requested);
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

async function main() {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        trial: { type: "boolean" }, jobs: { type: "string" }, only: { type: "string", multiple: true },
        check: { type: "boolean" }, fit: { type: "boolean" }, changed: { type: "boolean" }, since: { type: "string" }, keep: { type: "boolean" },
        fresh: { type: "boolean" }, help: { type: "boolean" },
    } });
    const usage = "Usage: bun run build:avatar [--check [--fresh] | --fit | --trial] [--changed | --since ref] [--keep] [--jobs N] [--only look]...";
    if (values.help) {
        console.info([usage, "No mode flag: replace selected runtime meshes and textures.",
            "--trial: generate and check candidates under avatar-review only.",
            "--fit: check motion pairs in existing runtime exports without generating assets.",
            "--check: compare regenerated assets byte for byte and check motion pairs.",
            "  It skips a look that passed on the same recorded inputs, runtime files and check code. --fresh checks every look.",
            "--changed: select only looks whose recorded inputs or runtime files changed (art/characters/meshes/inputs.json).",
            "--since ref: select only looks whose recorded inputs differ from those at a Git ref, such as main.",
            "--keep: keep the Blender sources of passing looks. Failed and trial looks are always kept.",
            `--jobs N: build up to N independent looks at once (1–${maxJobs}). Default: ${avatarJobs("check")} for --check here, 1 otherwise.`,
            "Repeat --only for each look: " + cast.map(row => row.key).join(", ")].join("\n"));
        return;
    }
    if ([values.fit, values.check, values.trial].filter(Boolean).length > 1) throw new Error(usage);
    if (values.fresh && !values.check) throw new Error("Use --fresh with --check.");
    startJob("background");
    const mode: Mode = values.trial ? "trial" : values.check ? "check" : values.fit ? "fit" : "write";
    const jobs = jobBudget(avatarJobs(mode, values.jobs));
    // Validate the entire selection before opening Blender or overwriting a runtime file.
    const selected = new Set(values.only);
    for (const name of selected) if (!castStudy(name)) throw new Error(`Unknown fitted look: ${name}. Use --help for the list.`);
    let studies = cast.filter(row => !selected.size || selected.has(row.key));
    if (values.changed && values.since) throw new Error(usage);
    if (values.since) studies = await rebuiltSince(studies, values.since);
    // Unchanged sources read the same files, so only stale looks need the slower traced run.
    const writesRecord = mode === "write" || mode === "check";
    const stale = new Set(writesRecord || values.changed ? (await changedLooks(studies)).map(study => study.key) : []);
    if (values.changed) {
        studies = studies.filter(study => stale.has(study.key));
        if (!studies.length) return console.info("All selected looks match their recorded inputs. Nothing to build.");
    }
    const checks = mode === "check" ? await lookChecks({ fresh: values.fresh }) : undefined;
    const reused = checks ? await checks.passed(studies) : new Set<string>();
    if (reused.size) {
        studies = studies.filter(study => !reused.has(study.key));
        console.info(`Reused ${reused.size} ${reused.size === 1 ? "look" : "looks"} that passed --check on the same inputs. --fresh checks them again.`);
    }
    if (!studies.length) return;
    const previous = await readInputs();
    await mkdir("avatar-review", { recursive: true });
    const root = await mkdtemp("avatar-review/build-");
    if (mode === "check") await blender("character/test_fit.py");
    const failures: string[] = [];
    const record: InputRecord = {};
    const passed: { study: Study; ms: number }[] = [];
    const workers = Math.min(jobs, studies.length);
    let completed = 0;
    console.info(`Building ${studies.length} looks in ${root} with up to ${workers} ${workers === 1 ? "job" : "jobs"}.`);
    try {
        await buildBatch(studies, jobs, async study => {
            const dir = join(root, study.key);
            const started = performance.now();
            const traces = await checkLook(dir, study, mode, failures, selected.size > 0, writesRecord && stale.has(study.key));
            if (mode === "check") console.info(`Checked ${++completed}/${studies.length}: ${study.key}${failures.includes(study.key) ? " (failed)" : ""}`);
            if (!traces || failures.includes(study.key)) return console.info(`Kept ${dir}`);
            if (mode === "check") passed.push({ study, ms: performance.now() - started });
            if (traces.length) record[study.key] = await recordLook(study.key, traces, lookRequest(study, await savedControls(study.key)));
            // An untraced rewrite keeps its sources; only the runtime digest can move (a Blender upgrade, for example).
            else if (mode === "write" && previous[study.key]) record[study.key] = { ...previous[study.key]!, outputs: await outputDigest(study.key) };
            if (values.keep) console.info(`Kept ${dir}`);
            else await rm(dir, { recursive: true, force: true });
        });
    } finally {
        if (Object.keys(record).length) await writeInputs(record);
        // After the record: a look checked with a trace is keyed on its new entry.
        if (checks) console.info(`Saved receipts for ${await checks.save(passed)} of ${passed.length} passed looks.`);
        if (!(await readdir(root)).length) await rm(root, { recursive: true });
    }
    if (failures.length) throw new Error(`Garment clearance failed: ${failures.join(", ")}`);
}

/**
 * Build and check one look. Returns its Blender traces, or null when the run is a trial and the
 * sources must stay for inspection. Clearance failures are collected instead of stopping the batch.
 */
async function checkLook(dir: string, study: Study, mode: Mode, failures: string[], chosen: boolean, trace: boolean) {
    console.info(`Starting ${study.key} (${mode}${trace ? ", tracing inputs" : ""})`);
    const traces = mode === "fit" ? [] : await buildLook(dir, study, mode, undefined, trace);
    if (mode === "write") return traces;
    // A trial uses this run's quantized output, never the old module in art/characters/meshes.
    const candidate: MeshModule = mode === "trial" ? await import(resolve(dir, study.key + ".ts")) : await meshModule(study.key);
    const fit = candidateFit(study, await readPieces(candidate));
    if (mode === "trial") console.info(`${study.key}: Studio match. Candidate: ${dir}`);
    if (hasClearancePair(fit)) {
        await mkdir(dir, { recursive: true });
        try {
            await checkFit(dir, fit);
        } catch (error) {
            console.error(study.key, error);
            failures.push(study.key);
        }
    } else if (mode === "fit" && chosen) {
        throw new Error(`${study.key} has no motion pair or sleeve attachment to check.`);
    } else if (mode === "trial") {
        console.info("No motion pair or sleeve attachment. No clearance test ran. Inspect in motion.");
    }
    return mode === "trial" ? null : traces;
}

/** Encode each exported `<look>.packed` into `<look>.mesh` beside it. Returns the packed pieces by look. */
async function encodeExports(dir: string, looks: readonly string[]) {
    const packed = new Map<string, Uint8Array[]>();
    for (const look of looks) {
        const pieces = readPackedPieces(await Bun.file(join(dir, `${look}.packed`)).bytes());
        await Bun.write(join(dir, `${look}.mesh`), await encodeMeshFile(pieces));
        packed.set(look, pieces);
    }
    return packed;
}

/** Compare the decoded geometry of a committed `.mesh` file. This holds even when a codec upgrade changes the file bytes. */
async function decodesTo(target: string, pieces: readonly Uint8Array[]) {
    const committed = await decodeMeshFile(await Bun.file(target).bytes());
    return committed.length === pieces.length && committed.every((bytes, i) => Buffer.from(bytes).equals(pieces[i]!));
}

/**
 * Generate from source, never patch a runtime mesh. An explicit control override is trial-only.
 * Returns the Blender input traces for the look's record, or none when `trace` is off.
 */
export async function buildLook(dir: string, study: Study, mode: "trial" | "check" | "write", override?: Controls, trace = false) {
    const name = study.key;
    if (override && mode !== "trial") throw new Error("Candidate controls are trial-only");
    const values = override ? readControls(override) : await savedControls(name);
    await mkdir(dir, { recursive: true });
    for (const [file, body] of Object.entries(lookRequest(study, values))) {
        await Bun.write(join(dir, `${file}.json`), JSON.stringify(body));
    }
    const steps = ["generate", "export", ...(name === "mira-wayfarer" ? ["shoes"] : [])];
    const traces = trace ? steps.map(step => join(dir, `inputs-${step}.json`)) : [];
    await run(traces[0], "character/generate.py", dir, ...(mode === "write" ? [] : ["--check"]));
    await run(traces[1], "export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
    // Mira’s interchangeable shoes use the active outfit’s atlas.
    if (name === "mira-wayfarer") {
        await run(traces[2], "export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "shoes.json"), dir);
    }
    const packed = await encodeExports(dir, name === "mira-wayfarer" ? [name, "mira-shoes"] : [name]);
    for (const target of lookOutputs(name)) {
        const file = basename(target);
        const generated = await Bun.file(join(dir, file)).bytes();
        if (!generated.length) throw new Error(`Empty candidate: ${file}`);
        if (mode === "trial") continue;
        if (mode === "check") {
            const pieces = packed.get(basename(file, ".mesh"));
            if (pieces && !await decodesTo(target, pieces)) {
                throw new Error(`${target} decodes to other geometry than ${dir}. Review before regenerating.`);
            }
            if (!Buffer.from(generated).equals(await Bun.file(target).bytes())) {
                throw new Error(`${target} differs from ${dir}. Review before regenerating.`);
            }
            console.info(`Verified ${target} byte for byte.`);
        } else {
            await Bun.write(target, generated);
            console.info(`Built ${target}`);
        }
    }
    return traces;
}

if (import.meta.main) await main();
