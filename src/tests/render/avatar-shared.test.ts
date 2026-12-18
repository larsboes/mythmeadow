import { expect, test } from "bun:test";
import { castEnabled, castStudy, fittedLook, offeredCast, sharedCast } from "../../client/render/avatar/avatar-cast";
import { overlaysFor, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { nordicLook, nordicLooks } from "../../client/render/avatar/avatar-nordic";
import { excursionLook, travelLook } from "../../client/render/avatar/avatar-travel";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, wardrobe } from "../../domain/characters";
import { readCloudSave } from "../../domain/cloud-save";
import { loadLook } from "../../client/render/avatar/avatar-mesh-codec";
import { v3 } from "./mesh-tuples";

const equivalents = new Map<string, string>([
    ...nordicLooks.map(row => [row.legacy, row.key] as const),
    ["jun-chic", "mei-chic"], ["ren-chic", "mei-chic"], ["rowan-chic", "mei-chic"],
    ["kit-chic", "mei-chic"], ["mei-terrace", "linnea-islands"], ["kit-sound", "linnea-coastal"],
    ["mira-inlet", "linnea-coastal"], ["mei-tea", "linnea-coastal"],
]);

test("each character gets every distinct pattern once, including the Nordic cuts", () => {
    const expected = new Set(offeredCast.flatMap(row =>
        "pattern" in row || equivalents.has(row.key)
            ? [] : [row.key]));
    for (const { name } of characters) {
        const rows = offeredCast.filter(row => row.character === name);
        const patterns = rows.map(row => "pattern" in row ? row.pattern : equivalents.get(row.key) ?? row.key);
        expect(new Set(patterns).size, name).toBe(patterns.length);
        expect(new Set(patterns), name).toEqual(expected);
    }
});

test("North Ridge keeps distinct shoulder and waist widths on the same rig", async () => {
    const rig = castStudy("rowan-ridge")!.recipe.joints;
    let shoulders = 0, waist = 0;
    for (const key of ["ren-in-rowan-ridge", "jun-in-rowan-ridge", "rowan-ridge"] as const) {
        const { recipe, load } = castStudy(key)!;
        expect(recipe.joints).toEqual(rig);
        const parts = await loadLook(await load());
        const width = (binding: "body" | "arm", height: number) => Math.max(...parts
            .filter(part => part.binding === binding)
            .flatMap(part => v3(part.vertices))
            .filter(([, y]) => Math.abs(y - height) < .05)
            .map(([x]) => Math.abs(x)));
        const cap = width("arm", 2.48), belt = width("body", 2.10);
        expect(cap, key).toBeGreaterThan(shoulders);
        expect(belt, key).toBeGreaterThan(waist);
        shoulders = cap;
        waist = belt;
    }
});

test("shared tops keep the wearer, garment pigments, local and cloud saves and illustrated substitute", () => {
    expect(wardrobe.top.slice(41)).toEqual(["Creek Guide", "Summer Promenade", "Sand Coat", "River Festival",
        "Field Survey", "Seed Archivist", "City Trench", "Seed Faire", "Café Stockholm", "Midsummer",
        "Coastal Morning", "Trail Scout", "Orchard Chore", "Orchard Keeper", "Ridge Runner", "Orchard Social",
        "Cider Market", "North Ridge"]);
    for (const { character, pattern, key, recipe, label, top, dress } of sharedCast) {
        const id = characters.findIndex(row => row.name === character);
        const wearer = castStudy(fittedLook(character, defaultWardrobe)!)!.recipe;
        const donor = castStudy(pattern)!.recipe;
        expect(recipe.joints, key).toEqual(wearer.joints);
        for (const field of ["skin", "iris", "hair"] as const) {
            expect(recipe.pigments[field], key).toEqual(wearer.pigments[field]);
        }
        for (const field of ["coat", "skirt", "trousers", "boots"] as const) {
            expect(recipe.pigments[field], key).toEqual(donor.pigments[field]);
        }
        const keep = { coat: 1, hair: 3, hips: 2, shoeDye: 4, blouseDye: 2 };
        const style = { ...defaultWardrobe, ...keep, hairStyle: 4, bag: 1 };
        dress(style);
        expect(wardrobe.top[top], key).toBe(label);
        expect(style, key).toEqual({ ...defaultWardrobe, ...keep, top });
        const saved = encodeWardrobe(style);
        const cloud = readCloudSave({ appearance: id, style: saved, looks: [{ name: label, style: saved }],
            boutique: { crowns: 25, owned: {} } });
        expect(decodeWardrobe(cloud?.looks[0]?.style), key).toEqual(style);
        expect(fittedLook(character, decodeWardrobe(saved)!), key).toBe(key);
        const mixed = { ...style, hairStyle: 3 };
        const fallback = signatureFor(id, mixed)!;
        expect(fallback).toBe(`${signatureFor(id)!}-autumn` as const);
        expect(signatureFor(id, style)).toBe(castEnabled(character) ? key : fallback);
        expect(overlaysFor(id, mixed, fallback).top).toBe((travelLook(style) ?? excursionLook(style) ?? nordicLook(style))!.overlay);
    }
});
