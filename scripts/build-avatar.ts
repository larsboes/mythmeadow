import { mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { defaultWardrobe, type Wardrobe } from "../src/domain/characters";
import { limit, steps } from "../src/domain/tailoring";
import { fitJoints, tailorFigure } from "../src/client/render/avatar/avatar-tailoring";
import { decodeLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { cast, castStudy, type Study } from "../src/client/render/avatar/avatar-cast";
import type { FittedMesh } from "../src/client/render/avatar/avatar-study";
import { poseAvatar, type RigPose } from "../src/client/render/avatar/avatar-rig";

/** Keep the Blender source and manifest for inspection. Never write into a released signature. */
async function blender(script: string, ...args: string[]) {
    const process = Bun.spawn(["blender", "-b", "--factory-startup", "--offline-mode", "--disable-autoexec",
        "--python-exit-code", "1", "--python", `scripts/${script}`, "--", ...args], {
        stdout: "inherit", stderr: "inherit",
    });
    if (await process.exited !== 0) throw new Error(`Blender failed in ${script}`);
}

type SkirtFit = { study: Study; style: Wardrobe; kit: FittedMesh[] };

/** Discover clearance checks from the bound export, not a second list of outfit IDs. */
export async function skirtFit(study: Study): Promise<SkirtFit | undefined> {
    const { default: encoded } = await study.load();
    if (typeof encoded === "string" || !Object.hasOwn(encoded, "skirt")) return;
    const style = { ...defaultWardrobe };
    study.dress(style);
    // Keep both leg options, even when only one is visible. The blouse anchors the sleeve attachment check.
    const kit = decodeLook(encoded).filter(({ binding, panel }) => binding !== "body" || panel === "blouse");
    return { study, style, kit };
}

/** Pose the verified export with the actual game rig, then check triangle intersections in Blender. */
async function checkFit(dir: string, { study, kit, style: base }: SkirtFit) {
    const { key: name, recipe: { joints } } = study;
    console.info(`Checking skirt clearance: ${name} in ${dir}`);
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
    await Bun.write(join(dir, "fit.json"), JSON.stringify({ name, topology, poses: samples }));
    await blender("character/check_fit.py", dir);
}

async function main() {
    const { values } = parseArgs({ args: process.argv.slice(2), options: {
        only: { type: "string", multiple: true }, check: { type: "boolean" }, fit: { type: "boolean" }, help: { type: "boolean" },
    } });
    const usage = "Usage: bun run build:avatar [--check | --fit] [--only look ...]";
    if (values.help) {
        console.info(usage + "\nRepeat --only for each look: " + cast.map(row => row.key).join(", "));
        return;
    }
    if (values.fit && values.check) throw new Error(usage);
    // Validate the entire selection before opening Blender or overwriting a runtime file.
    const selected = new Set(values.only);
    for (const name of selected) if (!castStudy(name)) throw new Error(`Unknown fitted look: ${name}. Use --help for the list.`);
    const studies = cast.filter(row => !selected.size || selected.has(row.key));
    await mkdir("avatar-review", { recursive: true });
    const root = await mkdtemp("avatar-review/build-");
    const failures: string[] = [];
    for (const study of studies) {
        const dir = join(root, study.key);
        if (!values.fit) await buildLook(dir, study.key, Boolean(values.check));
        if (!values.fit && !values.check) continue;
        const fit = await skirtFit(study);
        if (fit) {
            await mkdir(dir, { recursive: true });
            try {
                await checkFit(dir, fit);
            } catch (error) {
                console.error(study.key, error);
                failures.push(study.key);
            }
        } else if (values.fit && selected.size) {
            throw new Error(`${study.key} has no skirt binding to check.`);
        }
    }
    if (failures.length) throw new Error(`Skirt clearance failed: ${failures.join(", ")}`);
}

async function buildLook(dir: string, name: string, check: boolean) {
    await blender("character/generate.py", dir, ...(check ? ["--check"] : []));
    await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
    for (const file of [`${name}.ts`, `${name}-detail.webp`]) {
        const generated = await Bun.file(join(dir, file)).bytes();
        const target = `art/characters/meshes/${file}`;
        if (check) {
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
