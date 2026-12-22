/**
 * Fit neutral garment parts to a wearer with the figure field, then compare them with that wearer's look today
 * (#32 modular prototype, pass condition 3).
 *
 *   bun scripts/compare-avatar-figure.ts <garment look> <wearer look>
 *
 * Reads `avatar-review/parts/<garment look>-neutral/` (export-avatar-parts.ts --neutral) and
 * `avatar-review/parts/<wearer look>/` (export-avatar-parts.ts). The wearer look is the garment look itself, or a
 * shared cut such as `jun-in-mira-wayfarer`, which today's pipeline generated for that wearer. Leg layers also move
 * by the stance difference. Prints, per part, the largest and 99th-percentile vertex offset in percent of the rest
 * height, the largest normal turn and the largest paint difference out of 255. Parts the wearer brings, such as the
 * head and hair, are listed as the wearer's own.
 */
import { join } from "node:path";
import { readPacked, positionScale, type PackedPart } from "../src/client/render/avatar/avatar-glb";
import { figureNormal, figureOf, figurePoint } from "../src/client/render/avatar/avatar-figure";
import type { Vec3 } from "../src/client/render/mesh";
import { castStudy } from "../src/client/render/avatar/avatar-cast";

type Record_ = { name: string; slug: string; piece: string };
/** Leg layers that figure.py lofts at `stance × side`. */
const stanceLayers = new Set(["leg", "boot", "stocking", "shaft"]);

async function parts(dir: string) {
    const { parts } = await Bun.file(join(dir, "parts", "parts.json")).json() as { parts: Record_[] };
    return new Map(await Promise.all(parts.map(async r =>
        [r.slug, { record: r, part: readPacked(await Bun.file(join(dir, "parts", `${r.slug}.part`)).bytes()) }] as const)));
}

function percentile(values: number[], p: number) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
}

/** Offsets, normal turn and paint difference of one fitted neutral part against the wearer's part today. */
function compare(neutral: PackedPart, today: PackedPart, fit: (p: Vec3, n: Vec3) => [Vec3, Vec3], height: number) {
    const offsets: number[] = [], turns: number[] = [], paints: number[] = [];
    const n = neutral.projection.length;
    for (let i = 0; i < n; i++) {
        const at = (a: Int16Array, k: number) => a[3 * i + k]! / positionScale;
        const unit = (a: Int8Array): [number, number, number] => {
            const v = [a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!], l = Math.hypot(...v) || 1;
            return [v[0]! / l, v[1]! / l, v[2]! / l];
        };
        const [p, normal] = fit([at(neutral.positions, 0), at(neutral.positions, 1), at(neutral.positions, 2)], unit(neutral.normals));
        offsets.push(Math.hypot(p[0] - at(today.positions, 0), p[1] - at(today.positions, 1), p[2] - at(today.positions, 2)) / height * 100);
        const t = unit(today.normals);
        turns.push(Math.acos(Math.min(1, normal[0] * t[0] + normal[1] * t[1] + normal[2] * t[2])) * 180 / Math.PI);
        paints.push(Math.max(...[0, 1, 2].map(k => Math.abs(neutral.colors[3 * i + k]! - today.colors[3 * i + k]!))));
    }
    const sameFaces = neutral.faces.length === today.faces.length && neutral.faces.every((f, i) => f === today.faces[i]);
    const sameUvs = neutral.uvs.every((u, i) => u === today.uvs[i]);
    const range = (v: number[], digits: number) => `${Math.max(...v).toFixed(digits)}/${percentile(v, .99).toFixed(digits)}`;
    return { offset: range(offsets, 3), turn: range(turns, 1), paint: range(paints, 0), sameFaces, sameUvs };
}

async function main() {
    const [garment, wearerLook] = Bun.argv.slice(2);
    if (!garment || !wearerLook) throw new Error("usage: compare-avatar-figure.ts <garment look> <wearer look>");
    const donor = castStudy(garment as Parameters<typeof castStudy>[0]), wearer = castStudy(wearerLook as Parameters<typeof castStudy>[0]);
    if (!donor || !wearer) throw new Error("unknown look");
    const neutralDir = join("avatar-review", "parts", `${garment}-neutral`);
    const shaped = new Map((await Bun.file(join(neutralDir, "parts", "shaped.json")).json() as { name: string; binding: string }[])
        .map(s => [s.name, s.binding]));
    const [neutral, today] = await Promise.all([parts(neutralDir), parts(join("avatar-review", "parts", wearerLook))]);
    const figure = figureOf(wearer.recipe.shape);
    const stance = wearer.recipe.shape.stance - donor.recipe.shape.stance;
    let height = 0;
    for (const { part } of today.values()) for (let o = 1; o < part.positions.length; o += 3) height = Math.max(height, part.positions[o]! / positionScale);
    console.log(`${garment} at the neutral figure, fitted to ${wearerLook}: ${JSON.stringify(figure)}, stance ${stance >= 0 ? "+" : ""}${stance.toFixed(3)}`);
    console.log(`${"part (max/p99)".padEnd(32)} ${"offset %".padStart(13)} ${"normal°".padStart(11)} ${"paint".padStart(8)}  topology`);
    for (const [slug, { record, part }] of today) {
        const source = neutral.get(slug);
        if (!source) { console.log(`${slug.padEnd(32)} wearer's own`); continue; }
        if (source.part.projection.length !== part.projection.length) {
            console.log(`${slug.padEnd(32)} vertex count ${source.part.projection.length} neutral, ${part.projection.length} today`);
            continue;
        }
        const binding = shaped.get(record.name);
        const shift = binding && stanceLayers.has(binding) ? stance : 0;
        const fit = (p: Vec3, n: Vec3): [Vec3, Vec3] => {
            if (!binding) return [p, n];
            const moved = figurePoint(p, binding, figure);
            return [[moved[0] + Math.sign(p[0]) * shift, moved[1], moved[2]], figureNormal(p, n, binding, figure)];
        };
        const r = compare(source.part, part, fit, height);
        console.log(`${slug.padEnd(32)} ${r.offset.padStart(13)} ${r.turn.padStart(11)} ${r.paint.padStart(8)}  ${r.sameFaces && r.sameUvs ? "same" : `faces ${r.sameFaces ? "same" : "differ"}, UVs ${r.sameUvs ? "same" : "differ"}`}`);
    }
}

if (import.meta.main) await main();
