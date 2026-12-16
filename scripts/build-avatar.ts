import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { defaultWardrobe, type Wardrobe } from "../src/domain/characters";
import { limit, steps } from "../src/domain/tailoring";
import { fitJoints, tailorFigure } from "../src/client/render/avatar/avatar-tailoring";
import { decodeLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { cast, castStudy, fittedLook, type MeshModule, type Study } from "../src/client/render/avatar/avatar-cast";
import type { FittedMesh } from "../src/client/render/avatar/avatar-study";
import { bindings, poseAvatar, type RigPose } from "../src/client/render/avatar/avatar-rig";

/** Keep the Blender source and manifest for inspection. Never write into a released signature. */
async function blender(script: string, ...args: string[]) {
    const process = Bun.spawn(["blender", "-b", "--factory-startup", "--offline-mode", "--disable-autoexec",
        "--python-exit-code", "1", "--python", `scripts/${script}`, "--", ...args], {
        stdout: "inherit", stderr: "inherit",
    });
    if (await process.exited !== 0) throw new Error(`Blender failed in ${script}`);
}

/** A validated Studio selection and its complete decoded panel set. */
export type PoseFit = { study: Study; style: Wardrobe; kit: FittedMesh[] };

/** Verify the candidate against its own Studio row, even before a runtime mesh exists. */
export function candidateFit(study: Study, encoded: MeshModule["default"]): PoseFit {
    if (typeof encoded === "string") throw new Error(`${study.key}: expected bound panels, not a single mesh`);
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
        if (!vertices.length || !faces.length || normals?.length !== vertices.length ||
            normals.some(n => !Number.isFinite(Math.hypot(...n))) || detailUVs?.length !== vertices.length ||
            faces.some(face => face.some(i => i >= vertices.length))) {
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

/** Pose the verified export with the actual game rig, then check triangle intersections in Blender. */
export async function checkFit(dir: string, { study, kit: parts, style: base }: PoseFit) {
    const sleeveAnchor = anchor(study);
    // Keep both leg options, even when only one is visible.
    const kit = parts.filter(({ binding, panel }) => binding !== "body" || (panel ?? binding) === sleeveAnchor);
    const { key: name, recipe: { joints } } = study;
    console.info(`Checking garment clearance: ${name} in ${dir}`);
    const poses: RigPose[] = ["rest", "poised", "heroic", ...gaitFrames.flatMap(frame =>
        [gaitPose("walk", frame), gaitPose("run", frame)])];
    const topology = kit.map(({ binding, panel, vertices, faces }) => ({ binding, panel, count: vertices.length, faces }));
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
        for (const pose of poses) {
            const sample = label + "-" + pose;
            const vertices = poseAvatar(groups, pose, pivots).flatMap(mesh => mesh.vertices.flat());
            await Bun.write(join(dir, sample + ".bin"), new Float32Array(vertices));
            samples.push(sample);
        }
    }
    await Bun.write(join(dir, "fit.json"), JSON.stringify({ name, topology, poses: samples, sleeveAnchor }));
    await blender("character/check_fit.py", dir);
}

const maxJobs = 4;

function validateJobs(jobs: number) {
    if (!Number.isInteger(jobs) || jobs < 1 || jobs > maxJobs) {
        throw new Error(`--jobs must be an integer from 1 to ${maxJobs}`);
    }
}

/** Each look owns its output folder. Drain running jobs on error before returning to the caller. */
export async function buildBatch(studies: readonly Study[], jobs: number, run: (study: Study) => Promise<void>) {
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
        trial: { type: "boolean" }, jobs: { type: "string", default: "1" }, only: { type: "string", multiple: true },
        check: { type: "boolean" }, fit: { type: "boolean" }, help: { type: "boolean" },
    } });
    const usage = "Usage: bun run build:avatar [--check | --fit | --trial] [--jobs N] [--only look]...";
    if (values.help) {
        console.info([usage, "No mode flag: replace selected runtime meshes and textures.",
            "--trial: generate and check candidates under avatar-review only.",
            "--fit: check motion pairs in existing runtime exports without generating assets.",
            "--check: compare regenerated assets byte for byte and check motion pairs.",
            `--jobs N: build up to N independent looks at once (1–${maxJobs}, default 1).`,
            "Repeat --only for each look: " + cast.map(row => row.key).join(", ")].join("\n"));
        return;
    }
    if ([values.fit, values.check, values.trial].filter(Boolean).length > 1) throw new Error(usage);
    const mode = values.trial ? "trial" : values.check ? "check" : values.fit ? "fit" : "write";
    // Validate the entire selection before opening Blender or overwriting a runtime file.
    const selected = new Set(values.only);
    for (const name of selected) if (!castStudy(name)) throw new Error(`Unknown fitted look: ${name}. Use --help for the list.`);
    const studies = cast.filter(row => !selected.size || selected.has(row.key));
    const jobs = Number(values.jobs);
    validateJobs(jobs);
    await mkdir("avatar-review", { recursive: true });
    const root = await mkdtemp("avatar-review/build-");
    if (mode === "check") await blender("character/test_fit.py");
    const failures: string[] = [];
    console.info(`Building ${studies.length} looks in ${root} with up to ${jobs} jobs.`);
    await buildBatch(studies, jobs, async study => {
        console.info(`Starting ${study.key} (${mode})`);
        const dir = join(root, study.key);
        if (mode !== "fit") await buildLook(dir, study, mode);
        if (mode === "write") return;
        // A trial uses this run's quantized output, never the old module in art/characters/meshes.
        const candidate: MeshModule = mode === "trial" ? await import(resolve(dir, study.key + ".ts")) : await study.load();
        const fit = candidateFit(study, candidate.default);
        if (mode === "trial") console.info(`${study.key}: Studio match. Candidate: ${dir}`);
        if (hasClearancePair(fit)) {
            await mkdir(dir, { recursive: true });
            try {
                await checkFit(dir, fit);
            } catch (error) {
                console.error(study.key, error);
                failures.push(study.key);
            }
        } else if (mode === "fit" && selected.size) {
            throw new Error(`${study.key} has no motion pair or sleeve attachment to check.`);
        } else if (mode === "trial") {
            console.info("No motion pair or sleeve attachment. No clearance test ran. Inspect in motion.");
        }
    });
    if (failures.length) throw new Error(`Garment clearance failed: ${failures.join(", ")}`);
}

/** Maximum change from the original recipe. Sweep is in model units; other controls are fractions. */
export const controlLimits = { jaw: .03, width: .06, depth: .08, sweep: .06 } as const;
export type Controls = Partial<Record<keyof typeof controlLimits, number>>;

/** Reject typos and absolute overrides outside the authoring range. */
export function readControls(raw: unknown): Controls {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Expected an object of fit controls");
    for (const [field, value] of Object.entries(raw)) {
        if (!Object.hasOwn(controlLimits, field) || typeof value !== "number" || !Number.isFinite(value) ||
            Math.abs(value) > controlLimits[field as keyof Controls]) throw new Error(`Invalid fit control: ${field}`);
    }
    return raw as Controls;
}

/** Only a reviewed per-look file affects normal exports. Trial overrides stay in a private build directory. */
export async function savedControls(name: string) {
    const file = Bun.file(`art/characters/${name}.fit.json`);
    return await file.exists() ? readControls(await file.json()) : {};
}

/** Generate from source, never patch a runtime mesh. An explicit control override is trial-only. */
export async function buildLook(dir: string, study: Study, mode: "trial" | "check" | "write", override?: Controls) {
    const name = study.key;
    if (override && mode !== "trial") throw new Error("Candidate controls are trial-only");
    const values = override ? readControls(override) : await savedControls(name);
    if (Object.keys(values).length) {
        const bindings = Object.fromEntries(Object.entries(study.pieces).map(([panel, spec]) => [panel, spec.binding]));
        await mkdir(dir, { recursive: true });
        await Bun.write(join(dir, "controls.json"), JSON.stringify({ name, bindings, limits: controlLimits, values }));
    }
    if ("pattern" in study) {
        await mkdir(dir, { recursive: true });
        await Bun.write(join(dir, "pattern.json"), JSON.stringify({
            pattern: study.pattern, character: study.character.toLowerCase(), recipe: study.recipe,
        }));
    }
    await blender("character/generate.py", dir, ...(mode === "write" ? [] : ["--check"]));
    await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
    const files = [`${name}.ts`, `${name}-detail.webp`];
    // Mira’s interchangeable shoes use the active outfit’s atlas.
    if (name === "mira-wayfarer") {
        await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "shoes.json"), dir);
        files.push("mira-shoes.ts");
    }
    for (const file of files) {
        const generated = await Bun.file(join(dir, file)).bytes();
        if (!generated.length) throw new Error(`Empty candidate: ${file}`);
        if (mode === "trial") continue;
        const target = `art/characters/meshes/${file}`;
        if (mode === "check") {
            if (!Buffer.from(generated).equals(await Bun.file(target).bytes())) {
                throw new Error(`${target} differs from ${dir}. Review before regenerating.`);
            }
            console.info(`Verified ${target} byte for byte.`);
        } else {
            await Bun.write(target, generated);
            console.info(`Built ${target}`);
        }
    }
    console.info(`Blender source: ${dir}/look.blend`);
}

if (import.meta.main) await main();
