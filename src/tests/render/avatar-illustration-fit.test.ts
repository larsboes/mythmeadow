import { expect, test } from "bun:test";
import { characters, collectionWardrobe, defaultWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { castStudy } from "../../client/render/avatar/avatar-cast";
import { avatarRasterProjection } from "../../client/render/avatar/avatar-raster";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import {
    dyePixel, loadSignatureMesh, rigJoints, signatureDyes, signatureFor, signatureParts, spriteFrame,
} from "../../client/render/avatar/avatar-signatures";
import { headings } from "../../client/render/scene/heading";
import { tris, v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

for (const [id, character] of characters.entries()) {
    test(`${character.name} keeps the original drawing under every illustrated cut`, async () => {
        for (const cut of [defaultWardrobe, collectionWardrobe(styleCollections[0], id), collectionWardrobe(styleCollections[3], id)]) {
            const style = { ...cut, build: 4, stature: 4, waist: 6, legs: 4, ease: 2, sleeve: 6, bootHeight: 4,
                hairLength: 3, volume: 4, ornament: 2, highlights: 1 };
            // Force the illustrated path even when freckles work on the fitted rig.
            const selected = signatureFor(id, style);
            if (selected && castStudy(selected)) {
                style.marks = 1;
                style.eyewear = 1;
            }
            const name = signatureFor(id, style)!;
            await loadSignatureMesh(name);
            const original = signatureParts(name, defaultWardrobe)[0]!;
            const model = avatarModel(id, style);
            const base = model[0]!;
            expect(base.vertices).not.toBe(original.vertices);
            expect(base.textureVertices).toBe(original.vertices);
            const finish = avatarModel(id, { ...style, topFinish: 2, bootFinish: 1 })[0]!;
            const changed = (low: number, high: number) => v3(base.vertices).some(([, y], i) => y > low && y < high &&
                vec3At(finish.vertexColors!, i)[0] !== vec3At(base.vertexColors!, i)[0]);
            expect(changed(.08, .20)).toBe(true);
            expect(changed(1.9, 2.4)).toBe(true);
            expect(changed(2.8, 3.2)).toBe(false);
            expect(model.length).toBeGreaterThan(1);
            expect(v3(base.vertices).every(vertex => vertex.every(Number.isFinite))).toBe(true);
            expect(v3(base.normals)?.every(n => Math.abs(1 - Math.hypot(...n)) < .001)).toBe(true);
            const joints = rigJoints(name, style);
            expect(joints.hip).toBeGreaterThan(rigJoints(name).hip);
            for (const frame of gaitFrames) {
                const posed = poseAvatar(model, gaitPose("run", frame), joints);
                for (const direction of headings) {
                    const view = spriteView(name, direction);
                    const { transform, unit } = avatarRasterProjection(view, spriteHeight);
                    expect(posed.every(mesh => v3(mesh.vertices).every(vertex => {
                        const [x, y] = transform(vertex, view.center);
                        return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
                    })), `${name} sprint ${frame} heading ${direction}`).toBe(true);
                }
            }
            expect(spriteFrame(name).padding * spriteView(name, 0).zoom).toBeCloseTo(.61);
        }
    });
}

for (const character of ["Kit", "Mira"]) test(`${character} keeps neighboring hair highlights attached after a haircut`, async () => {
    const id = characters.findIndex(row => row.name === character);
    const base = character.toLowerCase();
    const personal = collectionWardrobe(styleCollections[3], id);
    for (const style of [
        { ...defaultWardrobe, hairStyle: 2 },
        { ...defaultWardrobe, hairStyle: 2, hairLength: 4, volume: 4 },
        { ...personal, hairStyle: 1 },
        { ...personal, hairStyle: personal.hairStyle === 2 ? 3 : 2, hairLength: 4, volume: 4 },
        { ...defaultWardrobe, hairStyle: 3, hairLength: 8, volume: 8 },
    ]) {
        const name = signatureFor(id, style)!;
        expect([`${base}-autumn`, `${base}-personal`]).toContain(name);
        await loadSignatureMesh(name);
        const mesh = avatarModel(id, style)[0]!;
        const original = v3(mesh.textureVertices!);
        // A seam that stretches farther than a whole original triangle draws a spike at the neck.
        let longest = 0, stretch = 0;
        const moved = v3(mesh.vertices);
        for (const face of tris(mesh.faces)) for (const [i, a] of face.entries()) {
            if (original[a]![1] < 2.32) continue;
            const b = face[(i + 1) % 3]!;
            const length = (points: typeof original) =>
                Math.hypot(...points[a]!.map((v, axis) => v - points[b]![axis]!));
            const before = length(original);
            longest = Math.max(longest, before);
            stretch = Math.max(stretch, length(moved) - before);
        }
        expect(longest).toBeGreaterThan(0);
        expect(stretch, name).toBeLessThan(longest);
    }
});

test("Kit’s blonde dye reaches the lit curls without washing out the field cap", async () => {
    for (const name of ["kit", "kit-autumn", "kit-personal"] as const) {
        await loadSignatureMesh(name);
        const mesh = signatureParts(name, defaultWardrobe)[0]!;
        const crown = v3(mesh.vertices).flatMap(([, y], i) => y > 3.06 ? [vec3At(mesh.paintMasks!, i)[1]] : []);
        expect(crown.length).toBeGreaterThan(0);
        const coverage = crown.reduce((sum, mask) => sum + mask, 0) / crown.length;
        if (name === "kit") expect(coverage).toBeLessThan(.05);
        else expect(coverage).toBeGreaterThan(.9);
    }
});

test("blonde preserves the ink and highlights in Mei’s hair down to the waist", async () => {
    for (const name of ["mei", "mei-personal", "mei-autumn"] as const) {
        await loadSignatureMesh(name);
        const style = readWardrobe({ hair: 5, skin: 1 });
        const dyes = signatureDyes(name, style);
        const levels = [.03, .15, .24, .45, .68].map(v => dyePixel(v, v, v, 0, 1, 0, dyes));
        for (const k of [0, 1, 2] as const) {
            for (let i = 1; i < levels.length; i++) expect(levels[i]![k]).toBeGreaterThan(levels[i - 1]![k]);
            expect(levels.at(-1)![k]).toBeLessThan(1);
        }
        const original = signatureParts(name, defaultWardrobe)[0]!;
        const dyed = signatureParts(name, style)[0]!;
        const tips = v3(original.vertices).flatMap(([x,y,z], i) =>
            Math.abs(x) < .09 && y > 2.12 && y < 2.22 && z < -.2 ? [i] : []);
        expect(tips.length).toBeGreaterThan(0);
        expect(tips.filter(i => vec3At(dyed.vertexColors!, i)[0] > vec3At(original.vertexColors!, i)[0] + .15).length)
            .toBeGreaterThan(tips.length * .8);
    }
});
