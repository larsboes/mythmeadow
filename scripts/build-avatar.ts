import { mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { decodeLook } from "../src/client/render/avatar/avatar-mesh-codec";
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
async function checkFit(dir: string) {
    const { default: encoded } = await import("../art/characters/meshes/mira-promenade");
    const { joints } = await import("../art/characters/mira-study.json");
    // Include both lower-leg options. Neither should intersect the skirt.
    const groups = decodeLook(encoded).filter(({ binding }) => binding !== "body" && binding !== "boot");
    const poses: RigPose[] = ["rest", "poised", "heroic", ...gaitFrames.flatMap(frame =>
        [gaitPose("walk", frame), gaitPose("run", frame)])];
    const topology = groups.map(({ binding, vertices, faces }) => ({ binding, count: vertices.length, faces }));
    await Bun.write(join(dir, "fit.json"), JSON.stringify({ topology, poses }));
    for (const pose of poses) {
        const vertices = poseAvatar(groups, pose, joints).flatMap(mesh => mesh.vertices.flat());
        await Bun.write(join(dir, pose + ".bin"), new Float32Array(vertices));
    }
    await blender("character/check_fit.py", dir);
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--check")) throw new Error("Usage: bun run build:avatar [--check]");
await mkdir("avatar-review", { recursive: true });
const root = await mkdtemp("avatar-review/build-");
for (const name of ["mira-study", "mira-promenade"]) {
    const dir = join(root, name);
    await blender("character/generate.py", dir, ...args);
    await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
    for (const file of [`${name}.ts`, `${name}-detail.png`]) {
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
}
if (args.includes("--check")) await checkFit(root);
