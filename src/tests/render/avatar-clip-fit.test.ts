import { expect, test } from "bun:test";
import { castStudy } from "../../client/render/avatar/avatar-cast";
import { fittedClip } from "../../client/render/avatar/avatar-clip-fit";
import { avatarModel, fittings } from "../../client/render/avatar/avatar-models";
import { avatarFaces } from "../../client/render/avatar/avatar-raster";
import type { RigMesh } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, signatureFor, signatures, signatureParts, type SignatureName } from "../../client/render/avatar/avatar-signatures";
import type { Vec3 } from "../../client/render/mesh";
import { characters, defaultWardrobe, readWardrobe, wardrobe, type Wardrobe } from "../../domain/characters";
import { dyes, tailoring } from "../../domain/tailoring";
import { vec3At } from "../../client/render/mesh";
import { tris as triangles, v3 } from "./mesh-tuples";

await Promise.all(
    (Object.keys(signatures) as SignatureName[])
        .filter(name => !castStudy(name))
        .map(name => loadSignatureMesh(name)),
);

function scalpFor(index: number) {
    return fittings[signatureFor(index)!].scalp;
}

function buildIllustratedParts(index: number, style: Wardrobe, variant: "" | "-autumn" | "-personal" = ""): RigMesh[] {
    if (style.hairStyle || style.headwear >= 2) return avatarModel(index, { ...style, ornament: 0 });
    return signatureParts(`${signatureFor(index)!}${variant}`, style);
}

function centroid(meshes: RigMesh[]): Vec3 {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const mesh of meshes) {
        for (const [x, y, z] of v3(mesh.vertices)) {
            sx += x; sy += y; sz += z; n++;
        }
    }
    return [sx / n, sy / n, sz / n];
}

function pointTriangleDistSq(p: Vec3, a: Vec3, b: Vec3, c: Vec3): number {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
    const d1 = abx * apx + aby * apy + abz * apz;
    const d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
    const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2];
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
        const v = d1 / (d1 - d3);
        const dx = p[0] - (a[0] + v * abx), dy = p[1] - (a[1] + v * aby), dz = p[2] - (a[2] + v * abz);
        return dx * dx + dy * dy + dz * dz;
    }
    const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2];
    const d5 = abx * cpx + aby * cpy + abz * cpz;
    const d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
        const w = d2 / (d2 - d6);
        const dx = p[0] - (a[0] + w * acx), dy = p[1] - (a[1] + w * acy), dz = p[2] - (a[2] + w * acz);
        return dx * dx + dy * dy + dz * dz;
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
        const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
        const dx = p[0] - (b[0] + w * (c[0] - b[0])), dy = p[1] - (b[1] + w * (c[1] - b[1])), dz = p[2] - (b[2] + w * (c[2] - b[2]));
        return dx * dx + dy * dy + dz * dz;
    }
    const denom = 1 / (va + vb + vc);
    const v = vb * denom, w = vc * denom;
    const dx = p[0] - (a[0] + abx * v + acx * w);
    const dy = p[1] - (a[1] + aby * v + acy * w);
    const dz = p[2] - (a[2] + abz * v + acz * w);
    return dx * dx + dy * dy + dz * dz;
}

function minSurfaceDistance(probe: RigMesh, parts: RigMesh[], scalp: number, hasHat: boolean): number {
    const maxY = hasHat ? scalp - .005 : scalp + .09;
    const minY = scalp - .16;
    const tris: [Vec3, Vec3, Vec3][] = [];
    for (const mesh of parts) {
        for (const [ia, ib, ic] of triangles(mesh.faces)) {
            const a = vec3At(mesh.vertices, ia), b = vec3At(mesh.vertices, ib), c = vec3At(mesh.vertices, ic);
            if (Math.max(a[1], b[1], c[1]) < minY || Math.min(a[1], b[1], c[1]) > maxY) continue;
            if (Math.hypot((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3) > .34) continue;
            tris.push([a, b, c]);
        }
    }
    let bestSq = Infinity;
    for (const p of v3(probe.vertices)) {
        for (const [a, b, c] of tris) {
            const dSq = pointTriangleDistSq(p, a, b, c);
            if (dSq < bestSq) bestSq = dSq;
        }
    }
    return Math.sqrt(bestSq);
}

function radialExtent(point: Vec3): number {
    return Math.hypot(point[0], point[2]);
}

function surfaceRayRadius(parts: RigMesh[], target: Vec3, hasHat: boolean, scalp: number): number {
    const len = Math.hypot(target[0], target[2]) || 1;
    const dir: Vec3 = [target[0] / len, 0, target[2] / len];
    const origin: Vec3 = [0, target[1], 0];
    const maxY = hasHat ? scalp - .014 : scalp + .08;
    let best = 0;
    for (const mesh of parts) {
        for (const [ia, ib, ic] of triangles(mesh.faces)) {
            const a = vec3At(mesh.vertices, ia), b = vec3At(mesh.vertices, ib), c = vec3At(mesh.vertices, ic);
            if (Math.max(a[1], b[1], c[1]) < target[1] - .005 || Math.min(a[1], b[1], c[1]) > target[1] + .005) continue;
            if (Math.min(a[1], b[1], c[1]) > maxY) continue;
            const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
            const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
            const hx = dir[1] * e2z - dir[2] * e2y;
            const hy = dir[2] * e2x - dir[0] * e2z;
            const hz = dir[0] * e2y - dir[1] * e2x;
            const det = e1x * hx + e1y * hy + e1z * hz;
            if (Math.abs(det) < 1e-7) continue;
            const inv = 1 / det;
            const sx = origin[0] - a[0], sy = origin[1] - a[1], sz = origin[2] - a[2];
            const u = inv * (sx * hx + sy * hy + sz * hz);
            if (u < -1e-6 || u > 1 + 1e-6) continue;
            const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
            const v = inv * (dir[0] * qx + dir[1] * qy + dir[2] * qz);
            if (v < -1e-6 || u + v > 1 + 1e-6) continue;
            const t = inv * (e2x * qx + e2y * qy + e2z * qz);
            if (t > .04 && t < .34 && t > best) best = t;
        }
    }
    return best;
}

test("returns empty when no ornament is selected and never mutates input parts", () => {
    const parts = buildIllustratedParts(0, defaultWardrobe);
    const snapshot = structuredClone(parts.map((m) => m.vertices));
    expect(fittedClip(parts, defaultWardrobe, scalpFor(0))).toEqual([]);
    expect(fittedClip(parts, readWardrobe({ ornament: 99 }), scalpFor(0))).toEqual([]);
    expect(parts.map((m) => m.vertices)).toEqual(snapshot);
});

test("all illustrated characters anchor every ornament cleanly on both sides", () => {
    for (const [index, character] of characters.entries()) {
        const scalp = scalpFor(index);
        const parts = buildIllustratedParts(index, defaultWardrobe);
        for (const ornamentSide of [0, 1] as const) {
            const side: -1 | 1 = ornamentSide ? 1 : -1;
            for (let ornament = 1; ornament < tailoring.ornament.length; ornament++) {
                const style = readWardrobe({ ornament, ornamentSide, ornamentDye: ornament % dyes.length });
                const added = fittedClip(parts, style, scalp);
                const label = `${character.name} side=${side} ornament=${ornament}`;
                expect(added.length, label).toBeGreaterThan(1);
                expect(added.every((m) => m.binding === "body"), label).toBeTrue();

                const faces = avatarFaces(added);
                expect(faces.length, label).toBeGreaterThan(20);
                expect(faces.every(({ normal, vertices }) =>
                    normal.every(Number.isFinite) && vertices.every((v) => v.every(Number.isFinite)),
                ), label).toBeTrue();

                const combDist = minSurfaceDistance(added[0]!, parts, scalp, false);
                const cc = centroid([added[0]!]);
                expect(combDist, `${label} combDist=${combDist.toFixed(4)} comb=${cc.map((n) => n.toFixed(3))}`).toBeLessThan(.018);

                const center = centroid(added.slice(1));
                expect(center[0] * side, `${label} x=${center[0].toFixed(3)}`).toBeGreaterThan(.065);
                expect(center[2], `${label} z=${center[2].toFixed(3)}`).toBeGreaterThan(.04);
                expect(center[1], `${label} y=${center[1].toFixed(3)}`).toBeGreaterThan(scalp - .12);
                expect(center[1], `${label} y=${center[1].toFixed(3)}`).toBeLessThan(scalp + .07);

                const localSurfR = surfaceRayRadius(parts, center, false, scalp);
                expect(radialExtent(center), `${label} ornamentR=${radialExtent(center).toFixed(3)} vs surfR=${localSurfR.toFixed(3)}`).toBeGreaterThan(localSurfR - .005);
                const ornamentDist = minSurfaceDistance(added[1]!, parts, scalp, false);
                expect(ornamentDist, `${label} ornamentDist=${ornamentDist.toFixed(4)}`).toBeLessThan(.032);

                // Ornament faces outward toward both the front (+Z) and side (side * +X) viewing angles.
                const dx = center[0] - cc[0], dy = center[1] - cc[1], dz = center[2] - cc[2];
                const dLen = Math.hypot(dx, dy, dz) || 1;
                expect((dx / dLen) * side, `${label} side visibility`).toBeGreaterThan(.18);
                expect(dz / dLen, `${label} front visibility`).toBeGreaterThan(.45);
                expect(radialExtent(center), `${label} ornament outside comb`).toBeGreaterThan(radialExtent(cc));
            }
        }
    }
});

test("Mei and Kit attach cleanly across signature, autumn, and personal meshes on both sides", () => {
    for (const index of [3, 5] as const) { // Kit = 3, Mei = 5
        const scalp = scalpFor(index);
        const name = characters[index]!.name;
        for (const variant of ["", "-autumn", "-personal"] as const) {
            const parts = buildIllustratedParts(index, defaultWardrobe, variant);
            for (const ornamentSide of [0, 1] as const) {
                const side: -1 | 1 = ornamentSide ? 1 : -1;
                const style = readWardrobe({ ornament: 1, ornamentSide, ornamentDye: 2 });
                const added = fittedClip(parts, style, scalp);
                const label = `${name}${variant} side=${side}`;
                expect(added.length, label).toBeGreaterThan(1);

                const combDist = minSurfaceDistance(added[0]!, parts, scalp, false);
                const cc = centroid([added[0]!]);
                expect(combDist, `${label} combDist=${combDist.toFixed(4)} comb=${cc.map((n) => n.toFixed(3))}`).toBeLessThan(.018);

                const center = centroid(added.slice(1));
                const localSurfR = surfaceRayRadius(parts, center, false, scalp);
                expect(radialExtent(center), `${label} visible outside surface`).toBeGreaterThan(localSurfR - .005);
                const ornamentDist = minSurfaceDistance(added[1]!, parts, scalp, false);
                expect(ornamentDist, `${label} ornamentDist=${ornamentDist.toFixed(4)}`).toBeLessThan(.032);
                expect(added.some((m) => m.color === dyes[2]!.color), `${label} applies ornamentDye`).toBeTrue();
            }
        }
    }
});

test("custom hairstyles keep clips anchored on the outer hair surface on both sides", () => {
    for (const index of [0, 3, 5] as const) { // Rowan, Kit, Mei
        const scalp = scalpFor(index);
        for (let hairStyle = 1; hairStyle < wardrobe.hairStyle.length; hairStyle++) {
            const style = readWardrobe({ hairStyle, ornament: 2, ornamentSide: hairStyle % 2 });
            const side: -1 | 1 = style.ornamentSide ? 1 : -1;
            const parts = buildIllustratedParts(index, style, "-autumn");
            const added = fittedClip(parts, style, scalp);
            const label = `${characters[index]!.name} hair=${hairStyle} side=${side}`;
            expect(added.length, label).toBeGreaterThan(1);
            const combDist = minSurfaceDistance(added[0]!, parts, scalp, false);
            expect(combDist, `${label} combDist=${combDist.toFixed(4)}`).toBeLessThan(.018);

            const center = centroid(added.slice(1));
            expect(center[0] * side, label).toBeGreaterThan(.065);
            expect(center[2], label).toBeGreaterThan(.035);
            const localSurfR = surfaceRayRadius(parts, center, false, scalp);
            expect(radialExtent(center), `${label} visible outside custom hair`).toBeGreaterThan(localSurfR - .005);
            expect(radialExtent(center) - localSurfR, `${label} no floating`).toBeLessThan(.045);
        }
    }
});

test("headwear keeps clips anchored at the temple below the brim, never floating on hat edges", () => {
    for (const index of [0, 2, 3, 5] as const) { // Rowan, Mira, Kit, Mei
        const scalp = scalpFor(index);
        for (let headwear = 2; headwear < wardrobe.headwear.length; headwear++) {
            for (const ornamentSide of [0, 1] as const) {
                const side: -1 | 1 = ornamentSide ? 1 : -1;
                const style = readWardrobe({ headwear, hairStyle: 2, ornament: 3, ornamentSide });
                const parts = buildIllustratedParts(index, style, "-autumn");
                const added = fittedClip(parts, style, scalp);
                const label = `${characters[index]!.name} hat=${headwear} side=${side}`;
                expect(added.length, label).toBeGreaterThan(1);

                const combDist = minSurfaceDistance(added[0]!, parts, scalp, true);
                expect(combDist, `${label} combDist=${combDist.toFixed(4)}`).toBeLessThan(.018);

                const center = centroid(added.slice(1));
                expect(center[0] * side, label).toBeGreaterThan(.065);
                expect(center[2], label).toBeGreaterThan(.035);
                expect(radialExtent(center), `${label} r=${radialExtent(center).toFixed(3)} center=${center.map((n) => n.toFixed(3))}`).toBeLessThan(.32);
                expect(center[1], `${label} below hat crown`).toBeLessThan(scalp);
            }
        }
    }
});
