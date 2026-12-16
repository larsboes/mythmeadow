import type { Wardrobe } from "../../../domain/characters";
import { adjustment } from "../../../domain/tailoring";
import { mapVec3s, rgb, smooth, vec3At, vertexCount, type Vec3 } from "../mesh";
import { fittedClip } from "./avatar-clip-fit";
import type { AvatarFitting } from "./avatar-hair";
import { hairEnvelope } from "./avatar-hair-fit";
import { standardJoints, type RigMesh } from "./avatar-rig";
import { fabricChannel, fitHeight } from "./avatar-tailoring";

type Layers = { hairEnd: number; garmentStart: number; garmentEnd: number };

/** Blend a wash into the painted surface, preserving the underlying seams and embroidery. */
function finishGarment(mesh: RigMesh, style: Wardrobe, boot: number): RigMesh {
    const flat = rgb(mesh.color);
    const weights = mesh.paintMasks && Float64Array.from({ length: vertexCount(mesh) }, (_, i) => mesh.textureWeights?.[i] ?? 1);
    const vertexColors = mapVec3s(mesh.vertices, (_x, y, _z, i): Vec3 => {
        const base = mesh.vertexColors ? vec3At(mesh.vertexColors, i) : flat;
        const shoe = y < boot;
        const finish = shoe ? style.bootFinish : style.topFinish;
        if (!finish) return base;
        const [, hair = 0, skin = 0] = mesh.paintMasks ? vec3At(mesh.paintMasks, i) : [];
        const mask = shoe ? smooth(.03, .09, y) * smooth(boot, boot - .05, y)
            : smooth(1.62, 1.86, y) * smooth(2.63, 2.44, y) * (1 - skin) * (1 - hair);
        if (!mask) return base;
        const n = mesh.normals && vec3At(mesh.normals, i);
        const sheen = n ? Math.max(0, n[1] * .61 + n[2] * .79) ** 8 : 0;
        if (weights) weights[i] = weights[i]! * (1 - .38 * mask);
        const channel = (v: number) => v + mask * (fabricChannel(v, finish, sheen) - v);
        return [channel(base[0]), channel(base[1]), channel(base[2])];
    });
    return { ...mesh, vertexColors, textureWeights: weights ?? mesh.textureWeights };
}

/**
 * Illustrated figures have one continuous surface. Move every overlay through the
 * same space, but sample paint at the undistorted point, even after a gait change.
 */
export function tailorIllustration(parts: RigMesh[], style: Wardrobe, fit: AvatarFitting, layers?: Layers): RigMesh[] {
    const build = adjustment(style.build) * .075;
    const shoulders = adjustment(style.shoulders) * .065;
    const waist = adjustment(style.waist) * .095;
    const hips = adjustment(style.hips) * .065;
    const ease = adjustment(style.ease) * .085;
    const sleeve = adjustment(style.sleeve) * .08;
    const boot = adjustment(style.bootHeight) * .07;
    const length = adjustment(style.hairLength) * .12;
    const volume = adjustment(style.volume) * .11;
    const reshape = style.stature || style.legs || build || shoulders || waist || hips || ease || sleeve || boot || length || volume;
    const fitted = !reshape ? parts : parts.map((mesh, part) => {
        const source = mesh.normals;
        const normals = source && new Float64Array(source.length);
        const vertices = mapVec3s(mesh.vertices, (x, y, z, i): Vec3 => {
            const torso = smooth(.4, 1.4, y) * smooth(fit.neck, 2.49, y);
            const arm = smooth(.23, .36, Math.abs(x));
            const shoulder = smooth(2.2, 2.49, y) * smooth(fit.neck, 2.54, y);
            const belt = smooth(1.63, 1.95, y) * smooth(2.35, 2.04, y);
            const seat = smooth(.93, 1.54, y) * smooth(2.01, 1.69, y);
            const shirt = smooth(1.8, 2.16, y) * smooth(2.52, 2.3, y);
            const width = build * torso + shoulders * shoulder + hips * seat + waist * belt * (1 - arm);
            const loose = ease * shirt * (1 - arm);
            const hair = part === 0 ? hairEnvelope([x, y, z], mesh.paintMasks![3 * i + 1]!, fit) :
                Number(layers && part < layers.hairEnd);
            const fullness = volume * hair * smooth(fit.scalp + .11, fit.scalp - .07, y);
            const sx = 1 + width + loose + fullness;
            const sz = 1 + width * .68 + loose + fullness;
            const cuff = arm * smooth(1.53, 1.88, y) * smooth(2.42, 2.1, y);
            const shaft = smooth(.14, fit.boot, y) * smooth(fit.boot + .34, fit.boot, y);
            const fall = hair * smooth(fit.scalp, fit.neck - .17, y);
            const v = fitHeight(style, y, standardJoints.hip) - sleeve * cuff + boot * shaft - length * fall;
            if (source && normals) {
                const o = 3 * i;
                const nx = source[o]! / sx, ny = source[o + 1]!, nz = source[o + 2]! / sz;
                const magnitude = Math.hypot(nx, ny, nz) || 1;
                normals[o] = nx / magnitude;
                normals[o + 1] = ny / magnitude;
                normals[o + 2] = nz / magnitude;
            }
            return [x * sx, v, z * sz];
        });
        return { ...mesh, vertices, normals,
            textureVertices: mesh.paintMasks ? mesh.textureVertices ?? mesh.vertices : mesh.textureVertices };
    });
    const finished = !style.topFinish && !style.bootFinish ? fitted : fitted.map((mesh, i) =>
        i === 0 || (layers && i >= layers.garmentStart && i < layers.garmentEnd) ? finishGarment(mesh, style, fit.boot) : mesh);
    if (!style.ornament) return finished;
    return [...finished, ...fittedClip(finished, style, fitHeight(style, fit.scalp))];
}
