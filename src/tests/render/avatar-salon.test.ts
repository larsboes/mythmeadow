import { expect, test } from "bun:test";
import { castEnabled, castStudy, fittedLook, offeredCast, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { loadSignatureMesh, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { haircutName, longCut } from "../../client/render/avatar/avatar-cuts";
import { avatarModel } from "../../client/render/avatar/avatar-models";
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

for (const [id, { name }] of characters.entries()) {
    test(`${name} can adjust both length and volume on outfit hair and every salon cut`, async () => {
        if (!castEnabled(name)) return;
        const style = signatureWardrobe(id);
        const key = signatureFor(id, style)!;
        await loadSignatureMesh(key);
        for (let cut = 0; cut < wardrobe.hairStyle.length; cut++) {
            chooseWardrobeItem(style, "hairStyle", cut);
            const original = avatarModel(id, style);
            for (const field of ["hairLength", "volume"] as const) {
                const adjusted = avatarModel(id, { ...style, [field]: 4 });
                const moved = adjusted.some((part, i) =>
                    part.vertices.some((v, j) => Math.abs(v - original[i]!.vertices[j]!) > .001));
                expect(moved, `${key} ${cut} ${field}`).toBeTrue();
                const head = original[0]!;
                // The fitted face and its skin must stay put, even when hair shares the buffer.
                expect(head.vertices.every((v, j) => !head.paintMasks![j - j % 3 + 2] ||
                    v === adjusted[0]!.vertices[j])).toBeTrue();
                expect(adjusted.find(m => m.binding === "arm")!.vertices)
                    .toEqual(original.find(m => m.binding === "arm")!.vertices);
            }
        }
    });
}

test("women's loose salon cuts reach the shoulders even at minimum length and buns gather behind the head", async () => {
    for (const [id, { name, group }] of characters.entries()) {
        const labels = wardrobe.hairStyle.map((_, i) => haircutName(id, i));
        if (group === "Male") {
            expect(labels).toEqual([...wardrobe.hairStyle]);
            continue;
        }
        expect(new Set(labels).size).toBe(wardrobe.hairStyle.length);
        expect(labels.join(" ")).not.toMatch(/crop|short curls|quiff|French bob/i);
        if (!castEnabled(name)) continue;
        const style = { ...signatureWardrobe(id), hairLength: 8 };
        const key = signatureFor(id, style)!;
        await loadSignatureMesh(key);
        for (let i = 1; i < labels.length; i++) {
            chooseWardrobeItem(style, "hairStyle", i);
            const hair = avatarModel(id, style).filter(mesh => !mesh.detailUVs && mesh.vertexColors);
            const context = name + " " + labels[i];
            if (labels[i]!.endsWith("bun")) {
                const knot = hair.flatMap(m => v3(m.vertices)).filter(([, y, z]) => y > 2.73 && z < -.2);
                expect(knot.length, context).toBeGreaterThan(100);
                expect(hair.some(m => m.binding === "waves"), context).toBeFalse();
            } else {
                const ends = hair.filter(m => m.binding === "waves").flatMap(m => v3(m.vertices));
                expect(ends.some(([, y]) => y <= 2.45), context).toBeTrue();
            }
        }
    }
});

test("women's loose back locks and ponytails keep width at the hem", async () => {
    for (const [id, { name, group }] of characters.entries()) {
        if (group !== "Female" || !castEnabled(name)) continue;
        const style = signatureWardrobe(id);
        const key = signatureFor(id, style)!;
        await loadSignatureMesh(key);
        for (let i = 1; i < wardrobe.hairStyle.length; i++) {
            const { shape, name: label } = longCut(name, i)!;
            if (["braided", "bun", "twins"].includes(shape)) continue;
            chooseWardrobeItem(style, "hairStyle", i);
            const parts = signatureParts(key, style);
            const back = parts.filter(m => m.binding === "waves" && m.vertexColors && m.vertices[2]! < 0);
            const context = `${name} ${label}`;
            expect(back.length, context).toBeGreaterThan(0);
            for (const mesh of back) {
                const vertices = v3(mesh.vertices);
                const bottom = Math.min(...vertices.map(([, y]) => y));
                const rim = vertices.filter(([, y]) => y === bottom).map(([x]) => x);
                expect(Math.max(...rim) - Math.min(...rim), context).toBeGreaterThan(.02);
            }
        }
    }
});

test("the half-up bow meets the moving locks at the nape", async () => {
    for (const [id, { name, group }] of characters.entries()) {
        if (group !== "Female" || !castEnabled(name)) continue;
        const style = signatureWardrobe(id);
        const key = signatureFor(id, style)!;
        await loadSignatureMesh(key);
        chooseWardrobeItem(style, "hairStyle", wardrobe.hairStyle.findIndex((_, i) => longCut(name, i)?.shape === "ribbon"));
        const parts = signatureParts(key, style);
        const loops = parts.filter(m => m.color === "#af4759");
        expect(loops, name).toHaveLength(2);
        const locks = parts.filter(m => m.binding === "waves" && m.vertexColors).flatMap(m => v3(m.vertices));
        for (const loop of loops) {
            expect(loop.binding, name).toBe("waves");
            const rim = v3(loop.vertices);
            expect(locks.some(([x, y, z]) => rim.some(([u, v, w]) =>
                Math.hypot(x - u, y - v, z - w) < .01)), name).toBeTrue();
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
