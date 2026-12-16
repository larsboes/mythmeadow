import { expect, test } from "bun:test";
import { chooseWardrobeItem, decodeWardrobe, defaultWardrobe, encodeWardrobe, wardrobe } from "../../domain/characters";

test("choosing even the first separate removes a dress without changing shoes or hair", () => {
    for (const field of ["bottom", "top"] as const) {
        const style = { ...defaultWardrobe, footwear: 8, hairStyle: 2, onePiece: 1 };
        chooseWardrobeItem(style, field, 0);
        expect(style).toMatchObject({ onePiece: 0, footwear: 8, hairStyle: 2 });
    }
});

test("old bottom slots stay in place and explicit trousers survive a save", () => {
    expect(wardrobe.bottom.slice(0, 4)).toEqual(["Outfit bottom", "Pleated skirt", "Trail shorts", "Trousers"]);
    const style = { ...defaultWardrobe, top: wardrobe.top.indexOf("Wayfarer") };
    const before = encodeWardrobe(style);
    chooseWardrobeItem(style, "bottom", wardrobe.bottom.indexOf("Trousers"));
    expect(decodeWardrobe(encodeWardrobe(style))).toEqual(style);
    expect(decodeWardrobe(before)?.bottom).toBe(0);
});

test("a signature accessory replaces only its corresponding accessory slot", () => {
    const style = { ...defaultWardrobe, earrings: 2, eyewear: 1, bag: 1, neckwear: 3 };
    chooseWardrobeItem(style, "accessory", 10);
    expect(style).toMatchObject({ accessory: 10, earrings: 2, eyewear: 1, bag: 1, neckwear: 3 });
    chooseWardrobeItem(style, "accessory", 4);
    expect(style).toMatchObject({ accessory: 4, earrings: 2, eyewear: 0, bag: 1, neckwear: 3 });
    chooseWardrobeItem(style, "eyewear", 1);
    expect(style).toMatchObject({ accessory: 0, earrings: 2, eyewear: 1, bag: 1, neckwear: 3 });
});
