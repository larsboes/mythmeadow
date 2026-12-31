import { expect, test } from "bun:test";
import { collectionClothes, collectionHair, collectionWardrobe, defaultWardrobe, encodeWardrobe, styleCollections, type Wardrobe } from "../../domain/characters";
import { readCloudSave } from "../../domain/cloud-save";
import { readStoredCheckpoint } from "../../game/checkpoint";

// The original 12 wardrobe slots for each look, in on-disk order. Preset IDs were never in save data.
const savedLooks: { id: string; slots: number[]; saved?: Partial<Wardrobe> }[] = [
    { id: "market-tailoring", slots: [4, 0, 0, 1, 1, 0, 0, 0, 5, 3, 1, 2] },
    // The preset changed its color and lost its hat later. A saved copy keeps both.
    { id: "market-promenade", slots: [7, 0, 0, 2, 2, 0, 0, 0, 6, 2, 3, 3], saved: { coat: 7, headwear: 2 } },
    { id: "beret-and-denim", slots: [2, 0, 0, 3, 1, 0, 0, 0, 10, 6, 1, 8] },
    { id: "garden-brim", slots: [1, 0, 0, 5, 1, 0, 0, 0, 11, 3, 1, 8] },
    { id: "ivory-evening", slots: [3, 0, 0, 1, 1, 0, 0, 0, 12, 3, 1, 9] },
    { id: "polka-evening", slots: [8, 0, 0, 6, 1, 0, 0, 0, 13, 2, 3, 2] },
    { id: "ridge-tweed", slots: [5, 0, 0, 1, 4, 0, 0, 2, 8, 2, 2, 10] },
    { id: "fair-isle-vest", slots: [5, 0, 0, 1, 4, 0, 0, 2, 9, 2, 2, 10] },
];

test("new previews omit jewelry without changing the saved catalog", () => {
    for (const preset of styleCollections) {
        const look = collectionWardrobe(preset, 6);
        expect(look.earrings).toBe(0);
        expect(look.neckwear).toBeLessThan(2);
        expect([2, 7, 8, 9]).not.toContain(look.accessory);
        if (preset.id === "market-promenade") expect(look.accessory).toBe(3);
    }
});

// The checkpoint that accompanies a profile is independently stored and has no wardrobe fields.
const homestead = [13, 0, 0, 0, 0, 144, 0, 0, 0, 1, 0, 1, 0, 3, 1];

test.each(savedLooks)("the saved slots for $id still match its renamed preset", ({ id, slots, saved }) => {
    const appearance = 2;
    const name = "My saved look";
    const profile = readCloudSave({ appearance, style: slots, looks: [{ name, style: slots }],
        boutique: { crowns: 25, owned: {} } });
    expect(profile).toBeDefined();
    expect(readStoredCheckpoint(JSON.stringify(homestead))?.homestead).toEqual(homestead);

    const preset = styleCollections.find((collection) => collection.clothes.top === profile!.style.slots.top)!;
    const style = encodeWardrobe({ ...defaultWardrobe, ...collectionClothes(preset, appearance), ...collectionHair(preset, appearance), ...saved });
    expect(profile!.style).toEqual(style);
    expect(profile!.looks).toEqual([{ name, style }]);
    expect<string>(preset.id).toBe(id);
});
