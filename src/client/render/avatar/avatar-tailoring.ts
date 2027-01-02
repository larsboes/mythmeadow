import mira from "../../../../art/characters/mira-study.json";
import { shodLook } from "./avatar-borrowed";
import type { Recipe, Study } from "./avatar-cast";
import { characters, type Wardrobe } from "../../../domain/characters";
import { adjustment, dyes } from "../../../domain/tailoring";
import { mapVec3s, rgb, smooth, vec3At, type Vec3 } from "../mesh";
import { appendAvatarMantle } from "./avatar-fieldwear";
import { fabricKit } from "./avatar-fabrics";
import { fittedClip } from "./avatar-clip-fit";
import { hairOrnament } from "./avatar-ornaments";
import type { RigJoints, RigMesh } from "./avatar-rig";
import type { SkinnedPart } from "./avatar-skeleton";
import { bootLift, hasBootShaft, wearsSneakers } from "./avatar-travel";
import { studyJewelry, type FittedMesh } from "./avatar-study";

/** Stretch the legs and torso separately. Soles stay on the ground and the head moves intact. */
export function fitHeight(style: Wardrobe, y: number, pivot = mira.joints.hip) {
    const rise = adjustment(style.stature) * .083;
    const hip = rise * .57 + adjustment(style.legs) * .051;
    return y + hip * smooth(.36, pivot, y) + (rise - hip) * smooth(pivot, 2.57, y);
}

/** Move the pivots with the clothes, including the heel's stride radius. */
export function fitJoints(joints: RigJoints, style: Wardrobe): RigJoints {
    const at = (y: number) => fitHeight(style, y, joints.hip);
    return { hip: at(joints.hip), knee: at(joints.knee), shoulder: at(joints.shoulder), elbow: at(joints.elbow) };
}

/** A borrowed cut keeps the sleeve adjustment of the original garment. */
export function adjustableSleeves(study: Study, style: Wardrobe) {
    if (!("pattern" in study)) return !style.top || study.key === "mei-faire";
    return ["mira-study", "kit-survey", "mei-archivist", "mei-faire", "jun-scout", "ren-orchard", "rowan-keeper"].includes(study.pattern);
}

function shape(style: Wardrobe, mesh: FittedMesh, recipe: Recipe, boots: boolean, sleeves: boolean) {
    const arm = mesh.binding === "arm";
    const skirt = mesh.binding === "skirt";
    const boot = mesh.binding === "boot";
    const waves = mesh.binding === "waves";
    const summer = Boolean(style.top);
    const build = adjustment(style.build) * .074;
    const shoulders = adjustment(style.shoulders) * .068;
    const waist = adjustment(style.waist) * .098;
    const hips = adjustment(style.hips) * .061;
    const ease = adjustment(style.ease) * .09;
    const length = adjustment(style.hem) * .054;
    const flare = adjustment(style.flare) * .043;
    const depth = adjustment(style.pleats) * .006;
    const volume = adjustment(style.volume) * .074;
    const locks = adjustment(style.hairLength) * .078;
    const sleeve = adjustment(style.sleeve) * .07;
    const shaft = boots ? bootLift(style) : 0;
    // Preserve the artist's smooth normals across split UV seams. Use the
    // inverse horizontal scales for the fitted surface instead of re-welding it.
    const source = mesh.normals;
    const normals = source && new Float64Array(source.length);
    const vertices = mapVec3s(mesh.vertices, (x, y, z, i): Vec3 => {
        const body = smooth(.4, 1.4, y) * smooth(2.69, 2.49, y);
        const shoulder = smooth(2.21, 2.49, y) * smooth(2.68, 2.55, y);
        const belt = smooth(1.68, 2.06, y) * smooth(2.39, 2.11, y);
        const seat = smooth(.93, 1.54, y) * smooth(2.03, 1.72, y);
        // Move every layer at each seam together, including the strap, shirt piping and skirt lining.
        const width = build * body + shoulders * shoulder + hips * seat + (arm ? 0 : waist * belt);
        const loosen = !arm && !waves ? ease * smooth(2.04, 2.19, y) * smooth(2.52, 2.29, y) : 0;
        let sx = 1 + width + loosen, sz = 1 + .68 * width + loosen;
        let dx = 0, dz = 0;
        let v = fitHeight(style, y, recipe.joints.hip);
        if (arm && sleeves) {
            const drop = sleeve * smooth(1.77, 2.04, y) * smooth(2.45, 2.16, y);
            v -= drop;
            dx = Math.sign(x) * drop * .38;
        }
        if (skirt) {
            const fall = smooth(1.92, 1.42, y);
            const ridge = Math.cos(recipe.shape.pleat_count * Math.atan2(x, (z + .01) * 1.3));
            const spread = fall * (flare + depth * ridge / .35);
            sx *= 1 + spread;
            // A longer, narrower skirt still needs room for the leading knee.
            sz *= 1 + Math.max(0, spread) + fall * Math.max(0, length) * .94;
            v -= length * fall;
        }
        if (mesh.binding === "bag") {
            dz = smooth(1.93, 1.65, y) * (Math.max(0, flare) * .63 + Math.max(0, length) * .45);
        }
        if (waves) {
            // Anchor the bend over each shoulder. Spread the free locks along
            // the front and back of the arm instead of through the sleeve.
            const fall = smooth(2.49, 2.08, y);
            const clearance = Math.abs(locks) + Math.abs(volume);
            sx *= 1 + volume * fall * .4;
            dz = Math.sign(z) * smooth(2.63, 2.28, y) * smooth(.025, .14, Math.abs(z)) *
                (clearance * .39 + volume * .33);
            if (style.outerwear && z < 0) {
                const drape = smooth(2.72, 2.4, y) * smooth(-.05, -.17, z);
                // Translate the full cross-section. Clamping z would flatten overlapping strands.
                const room = .205 * smooth(-.39, -.22, z);
                dz -= room * drape * smooth(style.outerwear === 1 ? 1.36 : 1.68, 2.14, y);
            }
            v -= locks * fall;
        }
        if (boot) v += shaft * smooth(.16, summer ? .336 : .54, y);
        if (source && normals) {
            const o = 3 * i;
            const nx = source[o]! / sx, ny = source[o + 1]!, nz = source[o + 2]! / sz;
            const length = Math.hypot(nx, ny, nz) || 1;
            normals[o] = nx / length;
            normals[o + 1] = ny / length;
            normals[o + 2] = nz / length;
        }
        return [x * sx + dx, v, z * sz + dz];
    });
    return { ...mesh, vertices, normals };
}

function dye(index: number, fallback: string) {
    return dyes[index]?.color || fallback;
}

/** A matte wash lifts dark folds. A polished weave catches the key light. */
function fabricChannel(base: number, finish: number, sheen: number) {
    return Math.min(1, finish === 1 ? base * .78 + .105 : finish === 2 ? base * .91 + .23 * sheen : base);
}

function paint(style: Wardrobe, mesh: FittedMesh, shirtLight: number, shoeLight: number) {
    const { panel, binding, paintMasks, vertexColors } = mesh;
    if (!paintMasks) {
        const finish = binding === "skirt" ? style.skirtFinish : binding === "boot" ? style.bootFinish : 0;
        if (!finish || !mesh.normals) return vertexColors;
        const color = rgb(mesh.color);
        return mapVec3s(mesh.normals, (_nx, ny, nz, i) => {
            const sheen = Math.max(0, ny * .61 + nz * .79) ** 8;
            const [r, g, b] = vertexColors ? vec3At(vertexColors, i) : color;
            return [fabricChannel(r, finish, sheen), fabricChannel(g, finish, sheen), fabricChannel(b, finish, sheen)];
        });
    }
    if (!vertexColors) return vertexColors;
    const boots = binding === "boot" || panel === "shaft";
    const blouse = panel === "blouse" || panel === "collar" || panel === "sleeves";
    const skirt = binding === "skirt";
    const embroidery = panel === "stitches" || panel === "sprigs";
    const trim = rgb(dye(style.trim, "#ffd277"));
    const button = rgb(["#ffd277", "#e4ac51", "#fff3dc", "#353043"][style.buttons]!);
    const color = rgb(dye(boots ? style.shoeDye : style.blouseDye, "#ffffff"));
    const highlights = adjustment(style.highlights);
    return mapVec3s(vertexColors, (r, g, b, i): Vec3 => {
        const source: Vec3 = [r, g, b];
        const cloth = paintMasks[3 * i]!, hair = paintMasks[3 * i + 1]!;
        const [x, y, z] = vec3At(mesh.vertices, i);
        const light = (r + 2 * g + b) / 4;
        if (hair && highlights) {
            const shine = 1 + highlights * (.22 + .19 * Math.sin(x * 91 + y * 8 + z * 39));
            return [Math.min(1, r * shine), Math.min(1, g * shine), Math.min(1, b * shine)];
        }
        const facing = panel === "collar";
        const stud = panel === "clasp" || panel === "studs" || (facing && Math.abs(x) < .016 && r > b);
        const piping = embroidery || (facing && !stud && r > b);
        const shirt = blouse || panel === "vest" || panel === "tunic" || panel === "jacket" || panel === "overalls" ||
            panel === "bodice" || panel === "trench" || (!style.top && cloth);
        const finish = boots ? style.bootFinish : skirt ? style.skirtFinish : shirt ? style.topFinish : 0;
        const tint = stud && style.buttons ? button : piping && style.trim ? trim :
            (boots && style.shoeDye) || (blouse && !piping && !stud && style.blouseDye) ? color : undefined;
        if (!finish && !tint) return source;
        const scale = light / (stud || piping ? .75 : boots ? shoeLight : shirtLight);
        const normal = vec3At(mesh.normals!, i);
        const sheen = Math.max(0, normal[1] * .61 + normal[2] * .79) ** 8;
        const channel = (k: 0 | 1 | 2) => {
            const base = tint ? tint[k] * scale : source[k];
            return fabricChannel(base, finish, sheen);
        };
        return [channel(0), channel(1), channel(2)];
    });
}

/**
 * A skirt's weights hold its swing at the rest shape of its file. A tailored skirt swings by its new shape, so it drops
 * them and follows the formula rig. Limbs keep theirs: their joints move with the measurements.
 */
function swingByShape(piece: RigMesh, tailored: RigMesh): RigMesh {
    if (piece.binding !== "skirt" || !tailored.vertices.some((value, i) => value !== piece.vertices[i])) return tailored;
    const { joints: _, weights: __, ...rest } = tailored as RigMesh & Partial<SkinnedPart>;
    return rest;
}

/** Tailor a copy of the decoded kit. The shared rest pose and UVs remain reusable. */
export function tailorFigure(study: Study, kit: FittedMesh[], style: Wardrobe): RigMesh[] {
    // The wardrobe has already removed optional pieces. Only the selected row identifies the recipe.
    const { recipe, scalp } = study;
    const clips = scalp || style.independentHair ? fittedClip(kit, style, scalp || 2.98) :
        hairOrnament(style.ornament, dye(style.ornamentDye, "#e89357"), style.ornamentSide ? 1 : -1);
    const pieces = [...fabricKit(study, kit, style), ...studyJewelry(style, recipe.shape.head_scale), ...clips];
    if (style.outerwear && study.separates) {
        const layer: RigMesh[] = [];
        appendAvatarMantle(layer, style, characters.find(c => c.name === study.character)!.accent);
        for (const mesh of layer) pieces.push({ ...mesh, binding: "coat" });
    }
    const reshape = style.stature || style.legs || style.build || style.shoulders || style.waist || style.hips ||
        style.ease || style.sleeve || style.hem || style.pleats || style.flare || style.bootHeight;
    const drapeHair = style.outerwear || style.hairLength || style.volume;
    const recolor = style.highlights || style.shoeDye || style.bootFinish || style.topFinish || style.blouseDye ||
        style.trim || style.buttons || style.skirtFinish;
    if (!reshape && !drapeHair && !recolor) return pieces;
    // Normalize to the actual base pigment of each outfit's sleeved layer.
    const sleevePigment = study.sleeve ? recipe.pigments[study.sleeve] : undefined;
    const shirtLight = sleevePigment ? sleevePigment.reduce((sum, c) => sum + c, 0) / 765 : .27;
    const sleeves = adjustableSleeves(study, style);
    const shod = shodLook(study, style);
    const boots = hasBootShaft(shod.style, shod.study.key);
    const sneakers = wearsSneakers(shod.style, shod.study.key);
    const shoeLight = sneakers ? .93 : .38;
    return pieces.map(piece => {
        const adjust = reshape || drapeHair && piece.binding === "waves";
        const mesh = adjust ? swingByShape(piece, shape(style, piece, recipe, boots, sleeves)) : piece;
        return recolor ? { ...mesh, vertexColors: paint(style, mesh, shirtLight, shoeLight) } : mesh;
    });
}
