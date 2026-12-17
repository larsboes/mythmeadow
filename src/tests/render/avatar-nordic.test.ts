import { expect, test } from "bun:test";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, wardrobe } from "../../domain/characters";
import { readCloudSave } from "../../domain/cloud-save";
import { castEnabled, castStudy, fittedLook, offeredCast } from "../../client/render/avatar/avatar-cast";
import { loadLook } from "../../client/render/avatar/avatar-mesh-codec";
import { blowout, nordicLooks } from "../../client/render/avatar/avatar-nordic";
import { loadSignatureMesh, overlaysFor, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

test("All seven offer Nordic cuts. Kit’s saved outfits still resolve to their own models", () => {
    for (const { key, legacy, top } of nordicLooks) {
        for (const { name } of characters) {
            const look = fittedLook(name, { ...defaultWardrobe, top });
            expect(offeredCast.filter(row => row.character === name && row.key === look), name).toHaveLength(1);
        }
        expect(offeredCast.find(study => study.key === key)?.character).toBe("Linnea");
        for (const hairStyle of [0, blowout]) {
            const saved = { ...defaultWardrobe, top, hairStyle };
            expect(fittedLook("Kit", saved)).toBe(legacy);
            expect(fittedLook("Linnea", saved)).toBe(key);
        }
    }
});

for (const character of ["Kit", "Linnea"] as const) {
    const appearance = characters.findIndex(row => row.name === character);
    const enabled = castEnabled(character);
    const looks = nordicLooks.map(row => ({ ...row, key: character === "Kit" ? row.legacy : row.key }));
    const fallback = character === "Kit" ? "kit-autumn" : "linnea-autumn";

    test(`${character} Nordic tops preserve saved slots, texture, dye and fit between outfits`, () => {
        expect(wardrobe.top[16]).toBe("Quilted orchard vest");
        expect(nordicLooks.map(row => row.top)).toEqual([17, 18, 19]);
        expect(blowout).toBe(7);
        const style = { ...defaultWardrobe, sleeve: 2, hair: 6, skin: 1, shoeDye: 2, headwear: 3 };
        castStudy(looks[0]!.key)!.dress(style);
        expect(style).toMatchObject({ hairStyle: blowout, hair: 6, skin: 1, sleeve: 2, shoeDye: 2, headwear: 0 });
        for (const hairStyle of [0, blowout]) for (const { key, top, overlay } of looks) {
            style.hairStyle = hairStyle;
            castStudy(key)!.dress(style);
            expect(style).toMatchObject({ top, hairStyle, hair: 6, skin: 1, sleeve: 2, shoeDye: 2 });
            expect(fittedLook(character, style)).toBe(key);
            expect(signatureFor(appearance, style)).toBe(enabled ? key : fallback);
            const mixed = { ...style, hairStyle: 2 };
            expect(signatureFor(appearance, mixed)).toBe(fallback);
            expect(overlaysFor(appearance, mixed, fallback).top).toBe(overlay);
            expect(mixed.top).toBe(top);
            const saved = encodeWardrobe(style);
            const cloud = readCloudSave({ appearance, style: saved, looks: [{ name: key, style: saved }],
                boutique: { crowns: 25, owned: {} } });
            expect(decodeWardrobe(cloud?.style)).toEqual(style);
            expect(decodeWardrobe(cloud?.looks[0]?.style)).toEqual(style);
        }
    });

    for (const { key } of looks) test(`${key} selects one crown and one moving length without dyeing the face`, async () => {
        const study = castStudy(key)!;
        const style = { ...defaultWardrobe };
        study.dress(style);
        const all = await loadLook(await study.load());
        if (enabled) await loadSignatureMesh(key);
        for (const [hairStyle, root, length] of [[blowout, "smooth", "tresses"], [0, "ringlets", "waves"]] as const) {
            style.hairStyle = hairStyle;
            const parts = all.filter(part => !part.wear || part.wear(style));
            const hair = parts.filter(part => v3(part.paintMasks!).some(mask => mask[1]));
            expect(hair.map(part => part.panel)).toEqual([root, length]);
            // Each outfit's clip sits on the sleek crown and must not float over the curls.
            expect(parts.some(part => part.panel === "clip")).toBe(hairStyle === blowout);
            expect(hair.map(part => part.binding)).toEqual(["body", "waves"]);
            expect(hair.every(part => v3(part.paintMasks!).every(mask => mask[1] === 1))).toBeTrue();
            if (!enabled) continue;
            const copper = signatureParts(key, { ...style, hair: 6 });
            const blonde = signatureParts(key, { ...style, hair: 5 });
            expect(copper.map(part => part.panel)).toEqual(parts.map(part => part.panel));
            expect(copper.filter((part, i) => v3(part.vertexColors!).some((color, j) =>
                color[0] !== vec3At(blonde[i]!.vertexColors!, j)[0])).map(part => part.panel)).toEqual([root, length]);
        }
    });
}
