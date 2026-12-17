import { expect, test } from "bun:test";
import { characters, chooseWardrobeItem, defaultWardrobe, wardrobe } from "../../domain/characters";
import { castEnabled, castStudy, fittedLook, offeredCast, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { loadSignatureMesh, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { avatarModel } from "../../client/render/avatar/avatar-models";

test("every fitted outfit accepts the full shoe shelf, jewelry and face edits in either order", () => {
    for (const study of offeredCast) {
        const base = { ...defaultWardrobe };
        study.dress(base);
        for (let i = 1; i < wardrobe.footwear.length; i++) {
            const details = { facePreset: 2, face: 2, brows: 1, eyes: 2, marks: 1, earrings: 1, neckwear: 3 };
            const after = { ...base, ...details };
            const before = { ...defaultWardrobe, ...details };
            for (const style of [after, before]) chooseWardrobeItem(style, "footwear", i);
            study.dress(before);
            expect(before, study.key).toEqual(after);
            expect(fittedLook(study.character, after), study.key).toBe(study.key);
            expect(after.footwear).toBe(i);
        }
    }
});

for (const [id, { name }] of characters.entries()) {
    test.if(castEnabled(name))(`${name} swaps the actual face and both eyes without replacing clothes or hair`, async () => {
        const outfit = signatureWardrobe(id);
        const key = fittedLook(name, outfit)!;
        chooseWardrobeItem(outfit, "hairStyle", 3);
        await loadSignatureMesh(key);
        const original = signatureParts(key, outfit);
        const faces = new Set<string>();
        for (const [other, donor] of characters.entries()) {
            if (!castEnabled(donor.name)) continue;
            const style = { ...outfit, facePreset: other + 1, eyes: 3, face: 1 };
            await loadSignatureMesh(key, style);
            const parts = avatarModel(id, style);
            const face = parts.at(-1)!;
            const counts = [0, 0];
            for (let i = 0; i < face.vertices.length; i += 3) {
                if (face.paintMasks![i+2]) continue;
                const side = Number(face.vertices[i]! > 0);
                counts[side] = counts[side]! + 1;
            }
            expect(Math.min(...counts)).toBeGreaterThan(1000);
            expect(Math.abs(counts[0]! - counts[1]!)).toBeLessThan(5);
            expect(face.vertices.every(Number.isFinite)).toBeTrue();
            const lifted = avatarModel(id, { ...style, brows: 1 }).at(-1)!;
            // Facial ink and its underlying vertex pigment must remain registered.
            expect(lifted.detailUVs).toEqual(face.detailUVs);
            expect(lifted.vertices.some((v, i) => i % 3 === 1 && v > face.vertices[i]! + .003)).toBeTrue();
            expect(parts.find(p => p.binding === "arm")).toBe(original.find(p => p.binding === "arm"));
            expect(parts.at(-2)!.vertices).toEqual(original.at(-1)!.vertices);
            faces.add(Bun.hash(new Uint8Array(face.vertexColors!.buffer)).toString());
        }
        expect(faces.size).toBe(characters.filter(c => castEnabled(c.name)).length);
        expect(signatureParts(key, outfit)[0]!.faces).toEqual(original[0]!.faces);
    });

    test.if(castEnabled(name))(`${name} keeps the original trouser or skirt with a separate pair of boots`, async () => {
        const style = signatureWardrobe(id);
        const key = fittedLook(name, style)!;
        const study = castStudy(key)!;
        await loadSignatureMesh(key);
        const base = signatureParts(key, style);
        for (let i = 1; i < wardrobe.footwear.length; i++) {
            chooseWardrobeItem(style, "footwear", i);
            const kit = signatureParts(key, style);
            expect(study.fits(style)).toBeTrue();
            expect(kit.find(m => m.binding === "skirt")).toBe(base.find(m => m.binding === "skirt"));
            const shoes = kit.filter(m => m.binding === "boot");
            expect(shoes.length).toBeGreaterThan(0);
            expect(shoes.every(m => !base.includes(m) && m.vertices.every(Number.isFinite))).toBeTrue();
        }
    });
}
