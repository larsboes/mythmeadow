import { mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { readWardrobe } from "../src/domain/characters";
import { limit, steps } from "../src/domain/tailoring";
import { fitJoints, tailorFigure } from "../src/client/render/avatar/avatar-tailoring";
import { decodeLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { cast, castStudy } from "../src/client/render/avatar/avatar-cast";
import { poseAvatar, type RigPose } from "../src/client/render/avatar/avatar-rig";

/** Keep the Blender source and manifest for inspection. Never write into a released signature. */
async function blender(script: string, ...args: string[]) {
    const process = Bun.spawn(["blender", "-b", "--factory-startup", "--offline-mode", "--disable-autoexec",
        "--python-exit-code", "1", "--python", `scripts/${script}`, "--", ...args], {
        stdout: "inherit", stderr: "inherit",
    });
    if (await process.exited !== 0) throw new Error(`Blender failed in ${script}`);
}

/** Pose the verified export with the actual game rig, then check triangle intersections in Blender. */
// Skirted looks and the wardrobe each is checked in. Mei's blouse hangs over the skirt; Mira's boots stay out of it.
const skirtFits = {
    "mira-promenade": { top: 6, hairStyle: 2, blouse: false },
    "mei-faire": { top: 4, hairStyle: 8, blouse: true },
} as const;

async function checkFit(dir: string, name: keyof typeof skirtFits) {
    const { top, hairStyle, blouse: faire } = skirtFits[name];
    const study = castStudy(name)!;
    const { default: encoded } = await study.load();
    const { joints } = study.recipe;
    // Include both lower-leg options. Neither should intersect the skirt.
    const kit = decodeLook(encoded).filter(({ binding, panel }) =>
        binding === "body" ? faire && panel === "blouse" : faire || binding !== "boot");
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
        const style = readWardrobe({ top, hairStyle, ...fit });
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

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || !["--check", "--fit"].includes(args[0]!))) {
    throw new Error("Usage: bun run build:avatar [--check | --fit]");
}
await mkdir("avatar-review", { recursive: true });
const root = await mkdtemp("avatar-review/build-");
if (args.includes("--fit")) {
    for (const name of Object.keys(skirtFits) as (keyof typeof skirtFits)[]) await checkFit(root, name);
    process.exit(0);
}
for (const { key: name } of cast) {
    const dir = join(root, name);
    await blender("character/generate.py", dir, ...args);
    await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
    for (const file of [`${name}.ts`, `${name}-detail.webp`]) {
        const generated = await Bun.file(join(dir, file)).bytes();
        const target = `art/characters/meshes/${file}`;
        if (args.includes("--check")) {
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
    if (args.includes("--check") && name in skirtFits) await checkFit(dir, name as keyof typeof skirtFits);
}
