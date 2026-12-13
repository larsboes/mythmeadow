import { mkdir, mkdtemp } from "node:fs/promises";
import { join } from "node:path";

/** Keep the Blender source and manifest for inspection. Never write into a released signature. */
async function blender(script: string, ...args: string[]) {
    const process = Bun.spawn(["blender", "-b", "--factory-startup", "--offline-mode", "--disable-autoexec",
        "--python-exit-code", "1", "--python", `scripts/${script}`, "--", ...args], {
        stdout: "inherit", stderr: "inherit",
    });
    if (await process.exited !== 0) throw new Error(`Blender failed in ${script}`);
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--check")) throw new Error("Usage: bun run build:avatar [--check]");
const name = "mira-study";
await mkdir("avatar-review", { recursive: true });
const dir = join(await mkdtemp("avatar-review/build-"), name);
await blender("character/generate.py", dir);
await blender("export-avatar-mesh.py", join(dir, "look.blend"), join(dir, "look.json"), dir);
const generated = await Bun.file(join(dir, `${name}.ts`)).text();
const target = `art/characters/meshes/${name}.ts`;
if (args.includes("--check")) {
    if (generated !== await Bun.file(target).text()) throw new Error(`${target} differs from ${dir}. Review before regenerating.`);
    console.info(`Verified ${target} byte for byte.`);
} else {
    await Bun.write(target, generated);
    console.info(`Built ${target}. Blender source: ${dir}/look.blend`);
}
