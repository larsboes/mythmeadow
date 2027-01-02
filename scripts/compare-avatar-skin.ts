/**
 * Compare the skinned parts of a look with today's formula rig in every rig frame (#1 prototype, step 2).
 *
 *   bun scripts/compare-avatar-skin.ts [look] [--clearance]
 *
 * Reads the parts written by export-avatar-parts.ts under `avatar-review/parts/<look>/`. Prints the
 * largest and 99th-percentile vertex offset per piece and frame group, in percent of the rest height.
 * `--clearance` also runs the Blender garment clearance check on both rigs and compares the contacts.
 */
import { join } from "node:path";
import { parseArgs } from "node:util";
import { checkFit, candidateFit } from "./build-avatar";
import { readPartGlb } from "../src/client/render/avatar/avatar-glb";
import { influences, packInfluence } from "../src/client/render/avatar/avatar-weights";
import { castStudy, type MeshModule, type Study } from "../src/client/render/avatar/avatar-cast";
import { readLook } from "../src/client/render/avatar/avatar-mesh-codec";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { poseAvatar, type RigJoints, type RigMesh, type RigPose } from "../src/client/render/avatar/avatar-rig";
import { skinParts, type SkinnedPart } from "../src/client/render/avatar/avatar-skeleton";
import type { FittedMesh } from "../src/client/render/avatar/avatar-study";

/** Attach skin weights computed from each piece's own rest positions, as the exporter does. */
export function withWeights<T extends RigMesh>(parts: readonly T[], joints: RigJoints): (T & SkinnedPart)[] {
    const influence = influences(joints);
    return parts.map(part => {
        const n = part.vertices.length / 3;
        const indices = new Uint8Array(4 * n), weights = new Uint8Array(4 * n);
        for (let i = 0; i < n; i++) {
            const point = [part.vertices[3 * i]!, part.vertices[3 * i + 1]!, part.vertices[3 * i + 2]!] as const;
            const packed = packInfluence(influence([...point], part.binding));
            indices.set(packed.joints, 4 * i);
            weights.set(packed.weights, 4 * i);
        }
        return { ...part, joints: indices, weights };
    });
}

/** Skin any fitted kit, weighting pieces that arrive without weights (slider fits add jewelry and clips). */
export const skinPoser = (parts: FittedMesh[], pose: RigPose, joints: RigJoints) =>
    skinParts(withWeights(parts, joints), pose, joints) as FittedMesh[];

/** The committed kit, and a check that the exported files carry the same weights as `withWeights`. */
async function kitFor(study: Study, dir: string) {
    const module: MeshModule = await study.load();
    const encoded = await readLook(module);
    const fit = candidateFit(study, encoded);
    const records = (await Bun.file(join(dir, "parts", "parts.json")).json() as { parts: { slug: string; piece: string }[] }).parts;
    const weighted = withWeights(fit.kit, study.recipe.joints);
    for (const part of weighted) {
        const piece = part.panel ?? part.binding!;
        const files = await Promise.all(records.filter(r => r.piece === piece)
            .map(async r => readPartGlb(await Bun.file(join(dir, "glb", `${r.slug}.glb`)).bytes())));
        const stored = Buffer.concat(files.map(f => f.weights));
        if (!stored.equals(Buffer.from(part.weights))) throw new Error(`${piece}: exported weights differ from the rest-pose weights`);
    }
    return { fit, weighted };
}

const poses: RigPose[] = ["poised", "heroic", ...gaitFrames.flatMap(f => [gaitPose("walk", f), gaitPose("run", f)])];

function percentile(values: number[], p: number) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
}

async function main() {
    const { values, positionals } = parseArgs({ args: Bun.argv.slice(2), allowPositionals: true,
        options: { clearance: { type: "boolean", default: false } } });
    const key = positionals[0] ?? "mira-wayfarer";
    const study = castStudy(key as Parameters<typeof castStudy>[0]);
    if (!study) throw new Error(`Unknown look ${key}`);
    const dir = join("avatar-review", "parts", key);
    const { fit, weighted } = await kitFor(study, dir);
    const joints = study.recipe.joints;
    let height = 0;
    for (const part of weighted) for (let o = 1; o < part.vertices.length; o += 3) height = Math.max(height, part.vertices[o]!);
    console.log(`${key}: rest height ${height.toFixed(3)} model units. Offsets in % of that height (max / p99), normal turn in degrees (max).`);
    console.log(`${"piece".padEnd(10)} ${"stance".padStart(14)} ${"walk".padStart(14)} ${"run".padStart(14)} ${"normal°".padStart(8)}`);
    for (let p = 0; p < weighted.length; p++) {
        const name = weighted[p]!.panel ?? weighted[p]!.binding!;
        const groups: Record<string, number[]> = { stance: [], walk: [], run: [] };
        let turn = 0;
        for (const pose of poses) {
            const a = poseAvatar([weighted[p]!], pose, joints)[0]!, b = skinParts([weighted[p]!], pose, joints)[0]!;
            const group = pose.startsWith("walk") ? "walk" : pose.startsWith("run") ? "run" : "stance";
            for (let o = 0; o < a.vertices.length; o += 3) {
                groups[group]!.push(Math.hypot(a.vertices[o]! - b.vertices[o]!, a.vertices[o + 1]! - b.vertices[o + 1]!, a.vertices[o + 2]! - b.vertices[o + 2]!) / height * 100);
                const dot = a.normals![o]! * b.normals![o]! + a.normals![o + 1]! * b.normals![o + 1]! + a.normals![o + 2]! * b.normals![o + 2]!;
                turn = Math.max(turn, Math.acos(Math.min(1, dot)) * 180 / Math.PI);
            }
        }
        const cell = (v: number[]) => `${Math.max(...v).toFixed(3)} / ${percentile(v, .99).toFixed(3)}`.padStart(14);
        console.log(`${name.padEnd(10)} ${cell(groups.stance!)} ${cell(groups.walk!)} ${cell(groups.run!)} ${turn.toFixed(1).padStart(8)}`);
    }
    if (!values.clearance) return;
    for (const [label, poser] of [["formula", poseAvatar], ["skin", skinPoser]] as const) {
        await checkFit(join(dir, `clearance-${label}`), fit, poser as Parameters<typeof checkFit>[2]);
    }
}

if (import.meta.main) await main();
