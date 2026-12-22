/**
 * Check every combination of the modular prototype set for skin through cloth (#32, pass condition 2).
 *
 *   bun scripts/check-avatar-combinations.ts [--only <combination>]
 *
 * Each combination is a wearer, a hairstyle, a top, a bottom, shoes and, optionally, the coat from the set below. Garments come from
 * `avatar-review/modular/<look>/` fitted to the wearer; the wearer's skin parts (head and neck for the top's collar,
 * arms, bare legs) and the hairstyles come from today's exports under `avatar-review/parts/`. Each combination is
 * tailored to the five slider fits of the clearance check and skinned in its 19 frames. Garments hide the skin they
 * cover (`hideCovered`), as assembly does. Blender counts crossings of
 * skin vertices that show outside each garment, and outside the hair on the head (character/check_parts.py).
 *
 * A combination fails when today's clearance check (character/check_fit.py) fails in any frame or fit, or when more
 * skin vertices show through a garment than when the same wearer wears that garment's whole look. Hair on the other
 * character's head has no such baseline and is listed for visual review. Writes `avatar-review/modular/combinations/<combination>/` and `report.json`.
 */
import { join } from "node:path";
import { parseArgs } from "node:util";
import { blender, checkFit } from "./build-avatar";
import { decodeMesh } from "../src/client/render/avatar/avatar-mesh-codec";
import { fitGarment, hideCovered } from "../src/client/render/avatar/avatar-garments";
import { concatBytes, packParts, positionScale, readPartGlb, type PackedPart } from "../src/client/render/avatar/avatar-glb";
import { castStudy, type Study } from "../src/client/render/avatar/avatar-cast";
import { defaultWardrobe } from "../src/domain/characters";
import { limit, steps } from "../src/domain/tailoring";
import { fitJoints, tailorFigure } from "../src/client/render/avatar/avatar-tailoring";
import { gaitFrames, gaitPose } from "../src/client/render/avatar/avatar-gait";
import { bindings, poseAvatar, type RigMesh, type RigPose } from "../src/client/render/avatar/avatar-rig";
import { skinParts, type SkinnedPart } from "../src/client/render/avatar/avatar-skeleton";
import { pieceBinding } from "./avatar-parts/skeleton";
import { faceCount } from "../src/client/render/mesh";
import type { FittedMesh } from "../src/client/render/avatar/avatar-study";

type Character = "mira" | "jun";
const looks = { wayfarer: "mira-wayfarer", scout: "jun-scout" } as const;
type Look = keyof typeof looks;
/** Today's export of a wearer in a look: its head carries that look's collar. */
const builds: Record<Character, Record<Look, string>> = {
    mira: { wayfarer: "mira-wayfarer", scout: "mira-in-jun-scout" },
    jun: { wayfarer: "jun-in-mira-wayfarer", scout: "jun-scout" },
};
const tops: Record<Look, readonly string[]> = {
    wayfarer: ["day-bolero", "set-in-short-sleeves", "day-braid-and-pearls"],
    scout: ["scout-tunic", "undershirt-collar", "tunic-piping-and-emblem", "tunic-buttons-and-compass", "scout-sleeves", "ribbed-cuffs", "trail-belt-and-pouch"],
};
const bottoms: Record<Look, readonly string[]> = { wayfarer: ["petal-wrap", "twin-river-braid"], scout: ["cargo-trousers", "pocket-rivets"] };
const shoes = { sneakers: ["wayfarer", ["white-leather-sneakers"]], boots: ["scout", ["walking-boots", "bootlaces-and-hardware"]] } as const;
type Shoes = keyof typeof shoes;
const hairs: Record<Character, { build: string; parts: readonly string[] }> = {
    mira: { build: "mira-wayfarer", parts: ["festival-updo", "low-french-twist", "pearl-comb"] },
    jun: { build: "jun-scout", parts: ["scout-hair"] },
};
/** The set's coat, from Mira's Chic look. It keeps the formula rig (scripts/avatar-parts/skeleton.ts). */
const coat = { look: "mira-chic", wearing: { mira: "mira-chic", jun: "jun-in-mira-chic" }, parts: ["sand-walking-coat", "trench-sleeves"],
    whole: ["travel-dress", "belt-loop", "travel-skirt", "turned-edge", "sand-walking-coat", "trench-sleeves", "tights", "curved-heels", "ankle-trim"] } as const;

/** A combination of the set, or (`chic`) the wearer in the coat's whole look: the coat's baseline. */
type Combination = { wearer: Character; hair: Character; top: Look; bottom: Look; shoes: Shoes; coat?: boolean; chic?: boolean };
const label = (c: Combination) => c.chic ? `${c.wearer}-in-chic` : `${c.wearer}-hair-${c.hair}-top-${c.top}-bottom-${c.bottom}-${c.shoes}${c.coat ? "-coat" : ""}`;
/** One part of a combination, packed as its file stores it, with its piece and rig binding. */
type Source = PackedPart & { joints: Uint8Array; weights: Uint8Array; name: string; piece: string; binding: RigMesh["binding"]; kind: "skin" | "hair" | "garment" };
type Part = SkinnedPart & FittedMesh & { name: string; kind: Source["kind"] };

async function ownPart(build: string, slug: string, kind: Source["kind"]): Promise<Source> {
    const dir = join("avatar-review", "parts", build);
    const { parts } = await Bun.file(join(dir, "parts", "parts.json")).json() as { parts: { slug: string; piece: string }[] };
    const { piece } = parts.find(p => p.slug === slug)!;
    const part = readPartGlb(await Bun.file(join(dir, "glb", `${slug}.glb`)).bytes());
    return { ...part, name: slug, piece, binding: pieceBinding(castStudy(build as Parameters<typeof castStudy>[0])!, piece), kind };
}

/** Fit hair made for one head scale to another, as figure.py's Part.fit_head scales the crown. */
function refitHair(part: Source, from: number, to: number): Source {
    const unfit = (y: number) => {
        const u = (y - 3.15) / from;
        return u + 3.15 <= 2.82 ? u + 3.15 : (u + 2.7552) / .86;
    };
    const fit = (y: number) => 3.15 + (y - 3.15 - .14 * Math.max(0, y - 2.82)) * to;
    const positions = Int16Array.from(part.positions, (q, i) =>
        Math.round((i % 3 === 1 ? fit(unfit(q / positionScale)) : q / positionScale / from * to) * positionScale));
    return { ...part, positions };
}

async function garment(look: Look, slug: string, wearer: Character): Promise<Source> {
    return fitted(looks[look], builds[wearer][look], slug, wearer);
}

/** A garment of `pattern` fitted to the wearer's recipe in `wearing`. Formula garments carry no skin weights. */
async function fitted(pattern: string, wearing: string, slug: string, wearer: Character): Promise<Source> {
    const owner = castStudy(pattern as Parameters<typeof castStudy>[0])!;
    const recipe = castStudy(wearing as Parameters<typeof castStudy>[0])!.recipe;
    const file = await Bun.file(join("avatar-review", "modular", pattern, "garments", `${slug}.glb`)).bytes();
    const { joints, weights, ...part } = fitGarment(file, wearer, recipe.shape, owner.recipe.shape);
    const binding = pieceBinding(owner, part.piece);
    const skin = part.formula ? {} : { joints, weights };
    return { ...part, ...skin, name: slug, binding, kind: "garment" } as Source;
}

async function sources(c: Combination) {
    if (c.chic) return chicSources(c.wearer);
    const head = builds[c.wearer][c.top];
    const parts: Source[] = [
        await ownPart(head, "complexion", "skin"), await ownPart(head, "arms-and-hands", "skin"),
        ...(c.bottom === "wayfarer" ? [await ownPart(builds[c.wearer].wayfarer, "bare-legs", "skin")] : []),
    ];
    const headScale = (who: Character) => castStudy(hairs[who].build as Parameters<typeof castStudy>[0])!.recipe.shape.head_scale;
    for (const slug of hairs[c.hair].parts) {
        const hair = await ownPart(hairs[c.hair].build, slug, "hair");
        parts.push(c.hair === c.wearer ? hair : refitHair(hair, headScale(c.hair), headScale(c.wearer)));
    }
    for (const slug of tops[c.top]) parts.push(await garment(c.top, slug, c.wearer));
    for (const slug of bottoms[c.bottom]) parts.push(await garment(c.bottom, slug, c.wearer));
    const [shoeLook, shoeParts] = shoes[c.shoes];
    for (const slug of shoeParts) parts.push(await garment(shoeLook, slug, c.wearer));
    if (c.coat) for (const slug of coat.parts) parts.push(await fitted(coat.look, coat.wearing[c.wearer], slug, c.wearer));
    // Garments hide the skin they cover, as assembly does.
    const covers = parts.filter(p => p.kind === "garment");
    return parts.map(p => p.kind === "skin" ? hideCovered(p, p.binding!, covers.map(c => ({ ...c, binding: c.binding! }))) : p);
}

/** The wearer in today's Chic look with their own hair: skin from its export, every garment fitted from the files. */
async function chicSources(wearer: Character) {
    const build = coat.wearing[wearer];
    const parts = [await ownPart(build, "complexion", "skin"), await ownPart(build, "arms-and-hands", "skin")];
    for (const slug of hairs[wearer].parts) parts.push(await ownPart(hairs[wearer].build, slug, "hair"));
    for (const slug of coat.whole) parts.push(await fitted(coat.look, build, slug, wearer));
    return parts;
}

const decoded = (s: Source): Part => ({ ...decodeMesh(packParts([s])), binding: s.binding, ...(s.joints && { joints: s.joints, weights: s.weights }), name: s.name, kind: s.kind }) as Part;

/** Join the parts into pieces, as today's looks store them, for the clearance check. */
function pieceKit(parts: readonly Source[]): FittedMesh[] {
    const core = new Set<string>([...bindings, "skirt"]);
    return [...new Set(parts.map(p => p.piece))].map(piece => {
        const group = parts.filter(p => p.piece === piece);
        const skinned = group.every(p => p.joints);
        const mesh: FittedMesh & Partial<SkinnedPart> = { ...decodeMesh(packParts(group)), binding: group[0]!.binding,
            ...(skinned && { joints: concatBytes(group.map(p => p.joints)), weights: concatBytes(group.map(p => p.weights)) }) };
        if (!core.has(piece)) mesh.panel = piece as FittedMesh["panel"];
        return mesh;
    });
}

const poses: RigPose[] = ["rest", "poised", "heroic", ...gaitFrames.flatMap(f => [gaitPose("walk", f), gaitPose("run", f)])];
const max = steps.indexOf(limit), min = steps.indexOf(-limit);
/** The slider fits of the clearance check in scripts/build-avatar.ts. */
const fits = {
    original: {},
    full: { stature: max, legs: max, build: max, shoulders: max, hips: max, waist: max, flare: max, hem: max, pleats: max, hairLength: max, volume: max },
    slim: { stature: min, legs: min, build: min, shoulders: min, hips: min, waist: min, flare: min, hem: min, pleats: min, hairLength: min, volume: min },
    wide: { stature: min, legs: max, build: min, shoulders: min, hips: max, waist: min, flare: max, hem: min, pleats: min, hairLength: max, volume: min },
    long: { stature: max, legs: min, build: max, shoulders: max, hips: min, waist: max, flare: min, hem: max, pleats: max, hairLength: max, volume: max },
};

/** Skinned parts take their weights, the rest the formula rig. */
function pose(parts: Part[], rigPose: RigPose, joints: Study["recipe"]["joints"]): RigMesh[] {
    return parts.map(p => (p.joints ? skinParts([p], rigPose, joints) : poseAvatar([p], rigPose, joints))[0]!);
}

async function check(c: Combination, dir: string) {
    const all = await sources(c);
    const parts = all.map(decoded);
    const study = castStudy(c.chic ? coat.look : looks[c.top])!;
    const pairs: [string, string][] = [];
    for (const s of parts.filter(p => p.kind === "skin")) for (const g of parts.filter(p => p.kind === "garment")) pairs.push([s.name, g.name]);
    for (const h of parts.filter(p => p.kind === "hair")) pairs.push(["complexion", h.name]);
    const samples: string[] = [];
    for (const [name, fit] of Object.entries(fits)) {
        const style = { ...defaultWardrobe, ...fit };
        const tailored = tailorFigure(study, parts, style).slice(0, parts.length);
        const joints = fitJoints(study.recipe.joints, style);
        for (const rigPose of poses) {
            const posed = pose(tailored.map((t, i) => ({ ...parts[i]!, vertices: t.vertices, normals: t.normals })), rigPose, joints);
            const vertices = new Float32Array(posed.reduce((n, m) => n + m.vertices.length, 0));
            let at = 0;
            for (const mesh of posed) { vertices.set(mesh.vertices, at); at += mesh.vertices.length; }
            await Bun.write(join(dir, `${name}-${rigPose}.bin`), vertices);
            samples.push(`${name}-${rigPose}`);
        }
    }
    const groups = parts.map(p => ({ name: p.name, kind: p.kind, count: p.vertices.length / 3,
        faces: Array.from({ length: faceCount(p) }, (_, i) => Array.from(p.faces.subarray(3 * i, 3 * i + 3))) }));
    await Bun.write(join(dir, "parts.json"), JSON.stringify({ name: label(c), groups, pairs, samples }));
    await blender("character/check_parts.py", dir);
    const pokes = await Bun.file(join(dir, "pokes.json")).json() as Record<string, Record<string, number>>;
    // Today's clearance check: moving pairs and sleeve seams in every frame of the five fits.
    const style = { ...defaultWardrobe };
    study.dress(style);
    let clearance: string[] = [];
    try {
        await checkFit(join(dir, "clearance"), { study, style, kit: pieceKit(all) }, skinOrFormula);
    } catch {
        clearance = (await Bun.file(join(dir, "clearance", "clearance.json")).json() as { errors: string[] }).errors;
    }
    return { pokes, clearance };
}

/** The clearance check's poser: skinned pieces take their weights, the rest the formula rig. */
const skinOrFormula = (parts: FittedMesh[], rigPose: RigPose, joints: Study["recipe"]["joints"]) =>
    parts.map(p => ("weights" in p ? skinParts([p as FittedMesh & SkinnedPart], rigPose, joints) : poseAvatar([p], rigPose, joints))[0]!) as FittedMesh[];

/** The look a garment slug belongs to. */
function lookOf(slug: string): Look | undefined {
    for (const look of ["wayfarer", "scout"] as const) {
        if (tops[look].includes(slug) || bottoms[look].includes(slug) || shoes[look === "wayfarer" ? "sneakers" : "boots"][1].includes(slug as never)) return look;
    }
    return undefined;
}

async function main() {
    const { values } = parseArgs({ args: Bun.argv.slice(2), options: { only: { type: "string" } } });
    const all: Combination[] = [];
    for (const wearer of ["mira", "jun"] as const) for (const hair of ["mira", "jun"] as const)
        for (const top of ["wayfarer", "scout"] as const) for (const bottom of ["wayfarer", "scout"] as const)
            for (const shoe of ["sneakers", "boots"] as const) for (const withCoat of [false, true])
                all.push({ wearer, hair, top, bottom, shoes: shoe, coat: withCoat });
    // A wearer in one look's whole outfit with their own hair: the same-head baseline for that look's garments.
    const base = (wearer: Character, look: Look): Combination =>
        ({ wearer, hair: wearer, top: look, bottom: look, shoes: look === "wayfarer" ? "sneakers" : "boots" });
    const chic = (wearer: Character): Combination => ({ ...base(wearer, "wayfarer"), chic: true });
    const selected = values.only ? all.filter(c => label(c) === values.only) : all;
    const root = join("avatar-review", "modular", "combinations");
    const results = new Map<string, Awaited<ReturnType<typeof check>>>();
    const needed = [...(["mira", "jun"] as const).flatMap(w => [base(w, "wayfarer"), base(w, "scout"), chic(w)]), ...selected];
    for (const c of needed) {
        if (!results.has(label(c))) results.set(label(c), await check(c, join(root, label(c))));
    }
    const most = (c: Combination, pair: string) => Math.max(0, ...Object.values(results.get(label(c))!.pokes).map(counts => counts[pair] ?? 0));
    const report = selected.map(c => {
        const showing: Record<string, { samples: number; most: number; worst: string; baseline: number }> = {};
        const visual = new Set<string>();
        for (const [sample, counts] of Object.entries(results.get(label(c))!.pokes)) {
            for (const [pair, hits] of Object.entries(counts)) {
                const cover = pair.split(" / ")[1]!;
                const hair = hairs.mira.parts.includes(cover) || hairs.jun.parts.includes(cover);
                if (hair && c.hair !== c.wearer) { visual.add(pair); continue; }
                // The head carries the top's collar, so a hair baseline must use the same top. The coat's
                // baseline is the wearer in its whole look.
                const look = hair ? c.top : lookOf(cover);
                const baseline = most(look ? base(c.wearer, look) : chic(c.wearer), pair);
                if (hits <= baseline) continue;
                const f = showing[pair] ??= { samples: 0, most: 0, worst: sample, baseline };
                f.samples++;
                if (hits > f.most) Object.assign(f, { most: hits, worst: sample });
            }
        }
        const { clearance } = results.get(label(c))!;
        return { combination: label(c), passed: !clearance.length && !Object.keys(showing).length,
            clearance: clearance.slice(0, 5), clearanceErrors: clearance.length, showing, visual: [...visual] };
    });
    await Bun.write(join(root, "report.json"), JSON.stringify(report, null, 2) + "\n");
    for (const r of report) {
        const notes = [
            ...(r.clearanceErrors ? [`clearance: ${r.clearanceErrors} errors, first ${r.clearance[0]}`] : []),
            ...Object.entries(r.showing).map(([p, f]) => `${p} shows ${f.most} vertices (same wearer in that look: ${f.baseline}) in ${f.samples} samples, worst ${f.worst}`),
            ...(r.visual.length ? [`visual review: ${r.visual.join(", ")}`] : []),
        ];
        console.log(`${r.passed ? "pass" : "FAIL"} ${r.combination}${notes.length ? `\n    ${notes.join("\n    ")}` : ""}`);
    }
    console.log(`${report.filter(r => r.passed).length} of ${report.length} combinations pass.`);
}

if (import.meta.main) await main();
