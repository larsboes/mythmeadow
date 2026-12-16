import { expect, test } from "bun:test";
import { castEnabled, castStudy, fittedLook, offeredCast, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { loadSignatureMesh, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { spriteLook } from "../../client/render/avatar/avatar-bake";
import { characters, chooseWardrobeItem, decodeWardrobe, defaultWardrobe, encodeWardrobe, wardrobe } from "../../domain/characters";
import { readCloudSave } from "../../domain/cloud-save";
import { tris, v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

test("each salon cut keeps every offered fitted outfit, in either selection order", () => {
    for (const study of offeredCast) {
        const { key, character } = study;
        const id = characters.findIndex(row => row.name === character);
        const outfit = { ...defaultWardrobe, hair: 3, hips: 2 };
        study.dress(outfit);
        for (let cut = 1; cut < wardrobe.hairStyle.length; cut++) {
            const styled = { ...outfit };
            chooseWardrobeItem(styled, "hairStyle", cut);
            const first = { ...defaultWardrobe, hair: 3, hips: 2 };
            chooseWardrobeItem(first, "hairStyle", cut);
            study.dress(first);
            expect(first, key).toEqual(styled);
            expect(styled.hairStyle).toBe(cut);
            expect(fittedLook(character, styled), key).toBe(key);
            if (castEnabled(character)) expect(signatureFor(id, styled)).toBe(key);
            expect(spriteLook(id, styled)).not.toBe(spriteLook(id, outfit));
        }
    }
});

test("a salon choice survives local and cloud saves without changing legacy pairings", () => {
    const appearance = characters.findIndex(c => c.name === "Mira");
    const style = { ...defaultWardrobe };
    castStudy("mira-wayfarer")!.dress(style);
    chooseWardrobeItem(style, "hairStyle", 5);
    const saved = encodeWardrobe(style);
    const cloud = readCloudSave({ appearance, style: saved, looks: [{ name: "Away", style: saved }],
        boutique: { crowns: 25, owned: {} } });
    expect(decodeWardrobe(cloud?.style)).toEqual(style);
    expect(decodeWardrobe(cloud?.looks[0]?.style)).toEqual(style);
    const { independentHair, ...slots } = saved.slots;
    expect(independentHair).toBe(1);
    const old = decodeWardrobe({ version: 2, slots })!;
    expect(old.independentHair).toBe(0);
    expect(fittedLook("Mira", old)).toBeUndefined();
    expect(decodeWardrobe({ version: 2, slots: { ...slots, independentHair: 2 } })).toBeUndefined();
});

test("the salon bob follows the nape under Kit’s cap and twin braids carry moving ties", async () => {
    for (const [name, cut] of [["Kit", "Chic French bob"], ["Linnea", "Twin braids"]] as const) {
        if (!castEnabled(name)) continue;
        const id = characters.findIndex(row => row.name === name);
        const style = signatureWardrobe(id);
        const key = signatureFor(id, style)!;
        await loadSignatureMesh(key);
        chooseWardrobeItem(style, "hairStyle", wardrobe.hairStyle.indexOf(cut));
        const kit = signatureParts(key, style);
        if (name === "Kit") {
            expect(kit.some(mesh => mesh.panel === "hat")).toBeTrue();
            const ends = kit.filter(mesh => !mesh.detailUVs).flatMap(mesh =>
                v3(mesh.vertices).filter(([, y]) => y < 2.71));
            expect(ends.length).toBeGreaterThan(0);
            expect(ends.every(([, , z]) => z > -.23)).toBeTrue();
            expect(signatureParts(key, { ...style, headwear: 1 }).some(mesh => mesh.panel === "hat")).toBeFalse();
        } else {
            const ties = kit.filter(mesh => mesh.binding === "waves" && !mesh.vertexColors && mesh.color === "#963848");
            expect(ties).toHaveLength(2);
            expect(v3(ties[0]!.vertices).every(([x]) => x < 0)).toBeTrue();
            expect(v3(ties[1]!.vertices).every(([x]) => x > 0)).toBeTrue();
        }
    }
});

test("salon geometry replaces the cut and ties, not the face, clothing, cap or cached kit", async () => {
    for (const [id, character] of characters.entries()) {
        if (!castEnabled(character.name)) continue;
        const style = signatureWardrobe(id);
        const key = signatureFor(id, style)!;
        await loadSignatureMesh(key);
        const original = signatureParts(key, style);
        const body = original[0]!;
        const cuts = new Set<string>();
        for (let hairStyle = 1; hairStyle < wardrobe.hairStyle.length; hairStyle++) {
            const kit = signatureParts(key, { ...style, hairStyle, independentHair: 1 });
            const head = kit[0]!;
            expect(head.vertices).toBe(body.vertices);
            expect(tris(head.faces).some(([a]) => vec3At(head.paintMasks!, a)[1])).toBe(false);
            expect(kit.some(m => m.panel === "hat")).toBe(original.some(m => m.panel === "hat"));
            expect(kit.find(m => m.binding === "arm")).toBe(original.find(m => m.binding === "arm"));
            const hair = kit.filter(m => !m.detailUVs);
            expect(hair.length).toBeGreaterThan(0);
            expect(hair.every(m => v3(m.vertices).every(v => v.every(Number.isFinite)) &&
                v3(m.normals)?.every(v => v.every(Number.isFinite)))).toBe(true);
            cuts.add(JSON.stringify(hair.map(m => [v3(m.vertices).length, vec3At(m.vertices, 22), vec3At(m.vertices, 73)])));
        }
        expect(cuts.size, key).toBe(wardrobe.hairStyle.length - 1);
        expect(signatureParts(key, style)[0]).toBe(body);
    }
    for (const key of ["mira-wayfarer", "mei-faire"] as const) {
        const study = castStudy(key)!;
        if (!castEnabled(study.character)) continue;
        await loadSignatureMesh(key);
        const style = { ...defaultWardrobe };
        study.dress(style);
        const body = signatureParts(key, style)[0]!;
        const [start, end] = body.hairTrim![0]!;
        const remaining = signatureParts(key, { ...style, independentHair: 1, hairStyle: 11 })[0]!;
        const faces = new Set(tris(remaining.faces).map(face => face.join()));
        expect(end).toBeGreaterThan(start);
        expect(tris(body.faces).slice(start, end).some(face => faces.has(face.join()))).toBe(false);
        expect(tris(remaining.faces).length).toBe(tris(body.faces).filter(([a]) => !body.paintMasks![3 * a + 1]).length - (end - start));
    }
});
