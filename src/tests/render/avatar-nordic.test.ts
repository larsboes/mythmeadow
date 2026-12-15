import { expect, test } from "bun:test";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, wardrobe } from "../../domain/characters";
import { readCloudSave } from "../../domain/cloud-save";
import { castEnabled, castStudy, fittedLook } from "../../client/render/avatar/avatar-cast";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { blowout, nordicLooks } from "../../client/render/avatar/avatar-nordic";
import { loadSignatureMesh, overlaysFor, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";

const appearance = characters.findIndex(row => row.name === "Kit");
const enabled = castEnabled("Kit");

test("Kit’s Nordic tops append to the saved catalog and preserve texture, dye and fit between outfits", () => {
    expect(wardrobe.top[16]).toBe("Quilted orchard vest");
    expect(nordicLooks.map(row => row.top)).toEqual([17, 18, 19]);
    expect(blowout).toBe(7);
    const style = { ...defaultWardrobe, sleeve: 2, hair: 6, skin: 1, shoeDye: 2, headwear: 3 };
    castStudy(nordicLooks[0].key)!.dress(style);
    expect(style).toMatchObject({ hairStyle: blowout, hair: 6, skin: 1, sleeve: 2, shoeDye: 2, headwear: 0 });
    for (const hairStyle of [0, blowout]) for (const { key, top, overlay } of nordicLooks) {
        style.hairStyle = hairStyle;
        castStudy(key)!.dress(style);
        expect(style).toMatchObject({ top, hairStyle, hair: 6, skin: 1, sleeve: 2, shoeDye: 2 });
        expect(fittedLook("Kit", style)).toBe(key);
        expect(signatureFor(appearance, style)).toBe(enabled ? key : "kit-autumn");
        const mixed = { ...style, hairStyle: 2 };
        expect(signatureFor(appearance, mixed)).toBe("kit-autumn");
        expect(overlaysFor(appearance, mixed, "kit-autumn").top).toBe(overlay);
        expect(mixed.top).toBe(top);
        const saved = encodeWardrobe(style);
        const cloud = readCloudSave({ appearance, style: saved, looks: [{ name: key, style: saved }],
            boutique: { crowns: 25, owned: {} } });
        expect(decodeWardrobe(cloud?.style)).toEqual(style);
        expect(decodeWardrobe(cloud?.looks[0]?.style)).toEqual(style);
    }
});

for (const { key } of nordicLooks) test(`${key} selects one crown and one moving length without dyeing Kit's face`, async () => {
    const study = castStudy(key)!;
    const style = { ...defaultWardrobe };
    study.dress(style);
    const all = decodeLook((await study.load()).default);
    if (enabled) await loadSignatureMesh(key);
    for (const [hairStyle, root, length] of [[blowout, "smooth", "tresses"], [0, "ringlets", "waves"]] as const) {
        style.hairStyle = hairStyle;
        const parts = all.filter(part => !part.wear || part.wear(style));
        const hair = parts.filter(part => part.paintMasks!.some(mask => mask[1]));
        expect(hair.map(part => part.panel)).toEqual([root, length]);
        // Each outfit's clip sits on the sleek crown and must not float over the curls.
        expect(parts.some(part => part.panel === "clip")).toBe(hairStyle === blowout);
        expect(hair.map(part => part.binding)).toEqual(["body", "waves"]);
        expect(hair.every(part => part.paintMasks!.every(mask => mask[1] === 1))).toBeTrue();
        if (!enabled) continue;
        const copper = signatureParts(key, { ...style, hair: 6 });
        const blonde = signatureParts(key, { ...style, hair: 5 });
        expect(copper.map(part => part.panel)).toEqual(parts.map(part => part.panel));
        expect(copper.filter((part, i) => part.vertexColors!.some((color, j) =>
            color[0] !== blonde[i]!.vertexColors![j]![0])).map(part => part.panel)).toEqual([root, length]);
    }
});
