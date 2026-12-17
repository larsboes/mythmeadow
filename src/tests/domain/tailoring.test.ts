import { expect, test } from "bun:test";
import { decodeWardrobe, encodeWardrobe, lookFields, lookOptions, readWardrobe, wardrobeFields } from "../../domain/characters";
import { readCloudSave } from "../../domain/cloud-save";
import { fitFields } from "../../domain/tailoring";
import { Action } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";

const adjustments = [...fitFields, "facePreset", "independentShoes"] as const;

test("old looks keep their item IDs and default to the authored fit", () => {
    const slots = { top: 6, hairStyle: 2, hair: 3 };
    expect(decodeWardrobe({ version: 2, slots })).toEqual(readWardrobe(slots));
    expect(decodeWardrobe({ version: 2, slots })).toMatchObject({ facePreset: 0, independentShoes: 0 });
    expect(lookFields.slice(-3)).toEqual(["fabricVariant", "facePreset", "independentShoes"]);
    expect(lookFields.slice(0, wardrobeFields.length)).toEqual(wardrobeFields);
    expect(new Set(lookFields).size).toBe(lookFields.length);
});

test("equipped and named looks preserve every fitting across cloud restore", () => {
    const style = readWardrobe({ top: 6, hairStyle: 2 });
    for (const field of adjustments) style[field] = lookOptions[field].length - 1;
    const saved = encodeWardrobe(style);
    const cloud = readCloudSave({ appearance: 2, style: saved, looks: [{ name: "Riverside", style: saved }],
        boutique: { crowns: 25, owned: {} } });
    expect(decodeWardrobe(cloud?.style)).toEqual(style);
    expect(decodeWardrobe(cloud?.looks[0]?.style)).toEqual(style);
});

test("saves and room intents reject invalid fittings", () => {
    for (const field of adjustments) {
        for (const value of [-1, .5, lookOptions[field].length]) {
            const look = readWardrobe({ [field]: value });
            expect(decodeWardrobe(encodeWardrobe(look))).toBeUndefined();
            for (const action of [Action.Appearance, Action.Restyle]) {
                expect(validateFarmIntent({ kind: "operation", values: [action, 2, ...Object.values(look)] })).toBeFalse();
            }
        }
    }
});
