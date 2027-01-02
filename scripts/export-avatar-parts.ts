/**
 * Export each named Blender part of one fitted look as a skinned .glb, then prove that the parts,
 * joined at rest, rebuild the committed look byte for byte (#1 modular prototype, step 1).
 *
 *   bun scripts/export-avatar-parts.ts [look] [--out dir] [--reuse] [--neutral | --figure <recipe>]
 *
 * Writes to `avatar-review/parts/<look>/` by default and never touches runtime assets. `--reuse` skips
 * Blender and reads the part files of an earlier run. `--neutral` generates the garments at the neutral figure with
 * character/generate_parts.py, writes to `avatar-review/parts/<look>-neutral/` and records the shaped parts in
 * `parts/shaped.json`. `--figure <recipe>` keeps the look's cut on that recipe's body and writes to
 * `avatar-review/parts/<look>-as-<recipe>/`: the wearer's finish. Both skip the byte comparison.
 */
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parseGlb, parseGltf } from "@dylanebert/shallot/gltf";
import { blender } from "./build-avatar";
import { lookRequest, savedControls } from "./avatar-inputs";
import { castStudy, type MeshModule, type Study } from "../src/client/render/avatar/avatar-cast";
import { decodeMeshFile } from "../src/client/render/avatar/avatar-mesh-file";
import { packParts, partAttributes, readPacked, readPartGlb, writeGlb, type PackedPart } from "../src/client/render/avatar/avatar-glb";
import { jointNames, pieceBinding, skeleton, weigh } from "../src/client/render/avatar/avatar-weights";

type PartRecord = { name: string; slug: string; piece: string; role: string; hairTrim: boolean; vertices: number; triangles: number };

/** Today's look, the neutral figure, or the look's cut on another recipe's body. */
type Build = { kind: "today" } | { kind: "neutral" } | { kind: "figure"; recipe: string };

async function exportParts(study: Study, dir: string, build: Build) {
    const look = join(dir, study.key);
    await mkdir(look, { recursive: true });
    for (const [file, body] of Object.entries(lookRequest(study, await savedControls(study.key)))) {
        await Bun.write(join(look, `${file}.json`), JSON.stringify(body));
    }
    if (build.kind === "today") await blender("character/generate.py", look);
    else await blender("character/generate_parts.py", look, ...(build.kind === "figure" ? [build.recipe] : []));
    await blender("character/export_parts.py", join(look, "look.blend"), join(look, "look.json"), join(dir, "parts"));
    if (build.kind !== "today") await Bun.write(join(dir, "parts", "shaped.json"), Bun.file(join(look, "shaped.json")));
}

function skin(study: Study, record: PartRecord, part: PackedPart) {
    const binding = pieceBinding(study, record.piece);
    return { ...part, name: record.slug, ...weigh(part, binding, study.recipe.joints), binding };
}

/** Rebuild every committed piece from the part files read back from disk. */
async function verify(study: Study, records: readonly PartRecord[], dir: string) {
    const module: MeshModule = await study.load();
    const committed = await decodeMeshFile(await Bun.file(new URL(module.meshUrl).pathname).bytes());
    const back = new Map<string, ReturnType<typeof readPartGlb>>();
    for (const record of records) {
        const file = await Bun.file(join(dir, "glb", `${record.slug}.glb`)).bytes();
        const part = readPartGlb(file);
        // Shallot must decode the same file with one skin over the shared skeleton.
        const { json, bin } = parseGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
        const scene = parseGltf(json, bin ? [bin] : []);
        const mesh = scene.meshes[0]!;
        if (scene.skins.length !== 1 || scene.skins[0]!.joints.length !== jointNames.length || mesh.vertices.length / 8 !== record.vertices) {
            throw new Error(`${record.slug}: Shallot decodes ${scene.skins.length} skins and ${mesh.vertices.length / 8} vertices`);
        }
        for (let i = 0; i < part.weights.length; i += 4) {
            if (part.weights[i]! + part.weights[i + 1]! + part.weights[i + 2]! + part.weights[i + 3]! !== 255) {
                throw new Error(`${record.slug}: vertex ${i / 4} weights do not sum to one`);
            }
        }
        back.set(record.slug, part);
    }
    const failures: string[] = [];
    module.pieces.forEach((piece, i) => {
        const parts = records.filter(r => r.piece === piece).map(r => back.get(r.slug)!);
        const joined = parts.length ? packParts(parts) : new Uint8Array();
        if (!Buffer.from(joined).equals(Buffer.from(committed[i]!))) failures.push(piece);
    });
    const extra = [...new Set(records.map(r => r.piece))].filter(p => !module.pieces.includes(p));
    if (extra.length) failures.push(`unexpected pieces ${extra.join(", ")}`);
    // The comb's triangles must land where the committed body records its hair trim.
    let triangles = 0;
    const trim: [number, number][] = [];
    for (const record of records.filter(r => r.piece === "body")) {
        if (record.hairTrim) trim.push([triangles, triangles + record.triangles]);
        triangles += record.triangles;
    }
    if (JSON.stringify(trim) !== JSON.stringify(module.hairTrim ?? [])) failures.push(`hair trim ${JSON.stringify(trim)}`);
    return { pieces: module.pieces.length, failures };
}

async function main() {
    const { values, positionals } = parseArgs({
        args: Bun.argv.slice(2), allowPositionals: true,
        options: { out: { type: "string" }, reuse: { type: "boolean", default: false }, neutral: { type: "boolean", default: false },
            figure: { type: "string" },
            help: { type: "boolean", default: false } },
    });
    if (values.help) {
        console.log("bun scripts/export-avatar-parts.ts [look] [--out dir] [--reuse] [--neutral | --figure <recipe>]");
        return;
    }
    const key = positionals[0] ?? "mira-wayfarer";
    const study = castStudy(key as Parameters<typeof castStudy>[0]);
    if (!study) throw new Error(`Unknown look ${key}`);
    if (values.neutral && values.figure) throw new Error("Choose --neutral or --figure");
    const build: Build = values.figure ? { kind: "figure", recipe: values.figure } : values.neutral ? { kind: "neutral" } : { kind: "today" };
    const variant = build.kind === "figure" ? `${key}-as-${build.recipe}` : build.kind === "neutral" ? `${key}-neutral` : key;
    const dir = values.out ?? join("avatar-review", "parts", variant);
    if (!values.reuse) await exportParts(study, dir, build);
    const manifest = await Bun.file(join(dir, "parts", "parts.json")).json() as { look: string; parts: PartRecord[] };
    if (manifest.look !== key) throw new Error(`${dir} holds ${manifest.look}, not ${key}`);
    await mkdir(join(dir, "glb"), { recursive: true });
    for (const name of await readdir(join(dir, "glb"))) if (name.endsWith(".glb")) await Bun.file(join(dir, "glb", name)).delete();
    const joints = skeleton(study.recipe.joints);
    const rows: string[] = [];
    for (const record of manifest.parts) {
        const part = readPacked(await Bun.file(join(dir, "parts", `${record.slug}.part`)).bytes());
        const skinned = skin(study, record, part);
        const glb = writeGlb({ name: record.slug, attributes: partAttributes(skinned), indices: skinned.faces,
            extras: { look: key, piece: record.piece, binding: skinned.binding, role: record.role, hairTrim: record.hairTrim, formula: skinned.formula, rigJoints: study.recipe.joints } }, joints);
        await Bun.write(join(dir, "glb", `${record.slug}.glb`), glb);
        rows.push(`${record.slug.padEnd(32)} ${record.piece.padEnd(9)} ${String(skinned.binding).padEnd(6)} ${String(record.vertices).padStart(6)} ${String(record.triangles).padStart(6)} ${String(glb.length).padStart(8)}`);
    }
    console.log(`${"part".padEnd(32)} ${"piece".padEnd(9)} ${"bind".padEnd(6)} ${"verts".padStart(6)} ${"tris".padStart(6)} ${"bytes".padStart(8)}`);
    console.log(rows.join("\n"));
    const { pieces, failures } = await verify(study, manifest.parts, dir);
    if (build.kind !== "today") {
        console.log(`${key}: ${manifest.parts.length} ${build.kind} parts in ${dir}; ${failures.length} of ${pieces} pieces differ from today's look.`);
        return;
    }
    if (failures.length) {
        console.error(`${key}: ${failures.length} of ${pieces} pieces differ at rest: ${failures.join("; ")}`);
        process.exit(1);
    }
    console.log(`${key}: ${manifest.parts.length} parts rebuild all ${pieces} committed pieces byte for byte at rest, and the hair trim range.`);
}

if (import.meta.main) await main();
