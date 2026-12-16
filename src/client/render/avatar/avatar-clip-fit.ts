import type { Wardrobe } from "../../../domain/characters";
import { dyes } from "../../../domain/tailoring";
import { faceNormal, vec3At, vertexCount, type Vec3 } from "../mesh";
import { hairOrnament, type Temple } from "./avatar-ornaments";
import type { RigMesh } from "./avatar-rig";

type Hit = { point: Vec3; normal: Vec3; t: number; hair: number; coat: number; partIndex: number };

const EPS = 1e-7;
const DEFAULT_DYE = "#e89357";
const MAX_HEAD_RADIUS = .34;

function dot(a: Vec3, b: Vec3): number {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function unit([x, y, z]: Vec3): Vec3 {
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
}

/** Estimate the head center from the illustrated base mesh so asymmetric faces stay balanced. */
export function headCenter(base: RigMesh | undefined, scalp: number): readonly [number, number] {
    if (!base) return [0, 0];
    let skinMinX = Infinity, skinMaxX = -Infinity;
    let headMinZ = Infinity, headMaxZ = -Infinity;
    const masks = base.paintMasks;
    for (let i = 0; i < vertexCount(base); i++) {
        const [x, y, z] = vec3At(base.vertices, i);
        if (y < scalp - .15 || y > scalp - .02) continue;
        if (Math.hypot(x, z) <= MAX_HEAD_RADIUS) {
            if (z < headMinZ) headMinZ = z;
            if (z > headMaxZ) headMaxZ = z;
        }
        if (!masks || masks[3 * i + 2]! >= .25) {
            if (x < skinMinX) skinMinX = x;
            if (x > skinMaxX) skinMaxX = x;
        }
    }
    const cx = Number.isFinite(skinMinX) ? Math.max(-.03, Math.min(.03, (skinMinX + skinMaxX) / 2)) : 0;
    const cz = Number.isFinite(headMinZ) ? Math.max(-.04, Math.min(.04, (headMinZ + headMaxZ) / 2)) : 0;
    return [cx, cz];
}

function rayTriangle(origin: Vec3, dir: Vec3, a: Vec3, b: Vec3, c: Vec3): { t: number; u: number; v: number } | undefined {
    const e1: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const h = cross(dir, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < EPS) return undefined;
    const inv = 1 / det;
    const s: Vec3 = [origin[0] - a[0], origin[1] - a[1], origin[2] - a[2]];
    const u = inv * dot(s, h);
    if (u < -EPS || u > 1 + EPS) return undefined;
    const q = cross(s, e1);
    const v = inv * dot(dir, q);
    if (v < -EPS || u + v > 1 + EPS) return undefined;
    const t = inv * dot(e2, q);
    return t > .04 && t <= MAX_HEAD_RADIUS ? { t, u, v } : undefined;
}

function castTempleRay(
    parts: RigMesh[],
    origin: Vec3,
    dir: Vec3,
    side: -1 | 1,
    maxY: number,
): Hit | undefined {
    const y = origin[1];
    let best: Hit | undefined;
    for (let p = 0; p < parts.length; p++) {
        const mesh = parts[p]!;
        const { vertices, faces, normals, paintMasks } = mesh;
        for (let f = 0; f < faces.length; f += 3) {
            const ia = faces[f]!, ib = faces[f + 1]!, ic = faces[f + 2]!;
            const a = vec3At(vertices, ia), b = vec3At(vertices, ib), c = vec3At(vertices, ic);
            if (Math.max(a[1], b[1], c[1]) < y - .01 || Math.min(a[1], b[1], c[1]) > y + .01) continue;
            if (Math.max(a[0] * side, b[0] * side, c[0] * side) < .02) continue;
            if (Math.max(a[2], b[2], c[2]) < -.02) continue;
            const hit = rayTriangle(origin, dir, a, b, c);
            if (!hit) continue;
            const point: Vec3 = [
                origin[0] + dir[0] * hit.t,
                origin[1] + dir[1] * hit.t,
                origin[2] + dir[2] * hit.t,
            ];
            if (point[1] > maxY || point[0] * side < .05 || point[2] < .01) continue;
            const w = 1 - hit.u - hit.v;
            let rawN: Vec3;
            if (normals) {
                const na = vec3At(normals, ia), nb = vec3At(normals, ib), nc = vec3At(normals, ic);
                rawN = unit([
                    w * na[0] + hit.u * nb[0] + hit.v * nc[0],
                    w * na[1] + hit.u * nb[1] + hit.v * nc[1],
                    w * na[2] + hit.u * nb[2] + hit.v * nc[2],
                ]);
            } else {
                rawN = faceNormal(a, b, c);
            }
            if (!rawN.every(Number.isFinite)) continue;
            const normal: Vec3 = dot(rawN, dir) < 0 ? [-rawN[0], -rawN[1], -rawN[2]] : rawN;
            const hair = paintMasks ? w * paintMasks[3 * ia + 1]! + hit.u * paintMasks[3 * ib + 1]! + hit.v * paintMasks[3 * ic + 1]! : 1;
            const coat = paintMasks ? w * paintMasks[3 * ia]! + hit.u * paintMasks[3 * ib]! + hit.v * paintMasks[3 * ic]! : 0;
            if (!best || hit.t > best.t) {
                best = { point, normal, t: hit.t, hair, coat, partIndex: p };
            }
        }
    }
    return best;
}

function rotateY([x, y, z]: Vec3, angle: number): Vec3 {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [x * c + z * s, y, -x * s + z * c];
}

function isHatSurface(hit: Hit): boolean {
    return hit.partIndex === 0 && hit.coat > .45 && hit.hair < .22;
}

function findTempleFrame(parts: RigMesh[], style: Wardrobe, scalp: number, side: -1 | 1): Temple {
    const [cx, cz] = headCenter(parts[0], scalp);
    const hasHat = style.headwear >= 2;
    const maxY = hasHat ? scalp - .014 : scalp + .055;
    // Cast horizontally so the hit lands at the exact temple height without overshooting into a crown or brim.
    const rayDir = unit([side * .64, 0, .77]);
    const viewN = unit([side * .60, hasHat ? .14 : .24, .76]);
    const heights = hasHat
        ? [scalp - .052, scalp - .066, scalp - .038]
        : [scalp - .028, scalp - .048, scalp - .068, scalp - .085];

    let anchor: Hit | undefined;
    for (const y of heights) {
        const candidate = castTempleRay(parts, [cx, y, cz], rayDir, side, maxY);
        if (!candidate) continue;
        if (!anchor) anchor = candidate;
        if (!isHatSurface(candidate)) {
            anchor = candidate;
            break;
        }
    }

    if (!anchor) {
        for (const yaw of [.16, -.16, .30, -.30]) {
            const candidate = castTempleRay(parts, [cx, heights[0]!, cz], rotateY(rayDir, yaw), side, maxY);
            if (candidate) {
                anchor = candidate;
                break;
            }
        }
    }

    if (!anchor) {
        const fallbackOrigin: Vec3 = [cx + side * .13, heights[0]!, cz + .11];
        return { origin: fallbackOrigin, normal: viewN };
    }

    // Clamp local hair creases outward, then blend with the viewing reference so the clip reads from front and 3/4 angles.
    const outwardN = unit([
        Math.max(.25, anchor.normal[0] * side) * side,
        Math.max(-.10, Math.min(.45, anchor.normal[1])),
        Math.max(.25, anchor.normal[2]),
    ]);
    const blendedN = unit([
        outwardN[0] * .45 + viewN[0] * .55,
        outwardN[1] * .45 + viewN[1] * .55,
        outwardN[2] * .45 + viewN[2] * .55,
    ]);

    // Check nearby probes across the clip footprint so adjacent hair locks never bury the ornament face.
    let maxAhead = 0;
    const probes: readonly [dy: number, yaw: number][] = [
        [.016, 0], [-.016, 0], [0, .14], [0, -.14],
    ];
    for (const [dy, yaw] of probes) {
        const py = anchor.point[1] + dy;
        if (py > maxY) continue;
        const probe = castTempleRay(parts, [cx, py, cz], rotateY(rayDir, yaw), side, maxY);
        if (!probe || isHatSurface(probe)) continue;
        const ahead = dot([
            probe.point[0] - anchor.point[0],
            probe.point[1] - anchor.point[1],
            probe.point[2] - anchor.point[2],
        ], blendedN);
        if (ahead > maxAhead) maxAhead = ahead;
    }

    // Keep lift tight so the comb (-0.031 along N) stays anchored inside the hair while the ornament clears it.
    const lift = .001 + Math.min(.006, maxAhead);
    const origin: Vec3 = [
        anchor.point[0] + blendedN[0] * lift,
        anchor.point[1] + blendedN[1] * lift,
        anchor.point[2] + blendedN[2] * lift,
    ];
    return { origin, normal: blendedN };
}

/** Build hair ornament meshes anchored to the actual upper-temple surface of an illustrated character. */
export function fittedClip(parts: RigMesh[], style: Wardrobe, scalp: number): RigMesh[] {
    if (!style.ornament) return [];
    const side: -1 | 1 = style.ornamentSide ? 1 : -1;
    const color = dyes[style.ornamentDye]?.color || DEFAULT_DYE;
    return hairOrnament(style.ornament, color, side, findTempleFrame(parts, style, scalp, side));
}
