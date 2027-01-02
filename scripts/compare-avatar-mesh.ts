/**
 * Compare a rebuilt look with its committed mesh and print the largest difference in shape, normals and paint (#1).
 *
 *   bun run compare:avatar <look>... [--from <build folder>]
 *
 * Generates each look in Blender under `avatar-review/`. `--from` reads an earlier build folder instead, such as one
 * that a failed `bun run build:avatar --check` kept. Never writes a runtime file.
 *
 * `identical` and `drift` exit with 0. Drift is paint that differs by at most `driftLimit` with everything else equal:
 * Blender on Linux does this to many looks. Anything else is a `change` and exits with 1.
 */
import { mkdir, mkdtemp } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { positionScale, readPacked } from "../src/client/render/avatar/avatar-glb";
import { decodeMeshFile } from "../src/client/render/avatar/avatar-mesh-file";
import { lookOutputs } from "./avatar-inputs";
import { studyFor } from "./avatar-parts/committed";
import { buildLook } from "./build-avatar";
import { startJob } from "./test-job";

/** The largest paint difference, out of 255, that counts as drift. */
export const driftLimit = 1;

/** Largest differences between two meshes: shape in model units, normals in degrees, paint out of 255. */
type MeshDifference = { shape: number; normals: number; paint: number; paintValues: number; other: string[] };

/** Compare packed pieces in file order. `other` names what has no size: counts, triangles, dye masks, weights and UVs. */
export function compareMeshes(rebuilt: readonly Uint8Array[], committed: readonly Uint8Array[]): MeshDifference {
    const result: MeshDifference = { shape: 0, normals: 0, paint: 0, paintValues: 0, other: [] };
    if (rebuilt.length !== committed.length) result.other.push(`${rebuilt.length} pieces, ${committed.length} committed`);
    for (let p = 0; p < Math.min(rebuilt.length, committed.length); p++) {
        const a = readPacked(rebuilt[p]!), b = readPacked(committed[p]!);
        const count = a.projection.length;
        if (count !== b.projection.length) {
            result.other.push(`piece ${p}: ${count} vertices, ${b.projection.length} committed`);
            continue;
        }
        for (const stream of ["faces", "dyes", "projection", "uvs"] as const) {
            if (!Buffer.from(a[stream].buffer).equals(Buffer.from(b[stream].buffer))) result.other.push(`piece ${p}: ${stream} differ`);
        }
        for (let i = 0; i < 3 * count; i += 3) {
            result.shape = Math.max(result.shape, Math.hypot(...[0, 1, 2].map(k => a.positions[i + k]! - b.positions[i + k]!)) / positionScale);
            result.normals = Math.max(result.normals, turn(a.normals.subarray(i, i + 3), b.normals.subarray(i, i + 3)));
            for (let k = 0; k < 3; k++) {
                const paint = Math.abs(a.colors[i + k]! - b.colors[i + k]!);
                if (paint) result.paintValues++;
                result.paint = Math.max(result.paint, paint);
            }
        }
    }
    return result;
}

/** The angle between two byte normals. Zero means equal bytes, so a parallel but different pair returns a tiny angle. */
function turn(n: Int8Array, m: Int8Array) {
    if (n.every((v, k) => v === m[k])) return 0;
    const dot = n[0]! * m[0]! + n[1]! * m[1]! + n[2]! * m[2]!;
    return Math.acos(Math.max(-1, Math.min(1, dot / (Math.hypot(...n) * Math.hypot(...m))))) * 180 / Math.PI || Number.EPSILON;
}

export function verdict({ shape, normals, paint, other }: MeshDifference): "identical" | "drift" | "change" {
    if (shape || normals || other.length || paint > driftLimit) return "change";
    return paint ? "drift" : "identical";
}

const usage = "Usage: bun run compare:avatar <look>... [--from <build folder>]";

async function main() {
    const { values, positionals } = parseArgs({ args: Bun.argv.slice(2), allowPositionals: true,
        options: { from: { type: "string" }, help: { type: "boolean" } } });
    if (values.help) return console.log(usage);
    if (!positionals.length) throw new Error(usage);
    const studies = positionals.map(studyFor);
    let root = values.from;
    if (!root) {
        startJob("background");
        await mkdir("avatar-review", { recursive: true });
        root = await mkdtemp("avatar-review/compare-");
    }
    const lines: string[] = [];
    let changed = false;
    for (const study of studies) {
        const dir = join(root, study.key);
        if (!values.from) await buildLook(dir, study, "trial");
        for (const target of lookOutputs(study.key)) {
            const file = basename(target);
            const rebuilt = await Bun.file(join(dir, file)).bytes(), committed = await Bun.file(target).bytes();
            if (!file.endsWith(".mesh")) {
                if (Buffer.from(rebuilt).equals(committed)) continue;
                lines.push(`change     ${file}: bytes differ`);
                changed = true;
                continue;
            }
            const difference = compareMeshes(await decodeMeshFile(rebuilt), await decodeMeshFile(committed));
            const result = verdict(difference);
            changed ||= result === "change";
            const { shape, normals, paint, paintValues, other } = difference;
            lines.push(`${result.padEnd(10)} ${file}: shape ${shape.toFixed(5)} units, normals ${normals.toFixed(2)}°, ` +
                `paint ${paint}/255 in ${paintValues} values${other.length ? `; ${other.join("; ")}` : ""}`);
        }
    }
    console.log(lines.join("\n"));
    console.log(`Rebuilt looks: ${root}`);
    if (changed) process.exitCode = 1;
}

if (import.meta.main) await main();
