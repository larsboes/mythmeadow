import { expect, test } from "bun:test";
import { chooseWardrobeItem, defaultWardrobe } from "../../domain/characters";

test("a signature accessory replaces only its corresponding accessory slot", () => {
    const style = { ...defaultWardrobe, earrings: 2, eyewear: 1, bag: 1, neckwear: 3 };
    chooseWardrobeItem(style, "accessory", 10);
    expect(style).toMatchObject({ accessory: 10, earrings: 2, eyewear: 1, bag: 1, neckwear: 3 });
    chooseWardrobeItem(style, "accessory", 4);
    expect(style).toMatchObject({ accessory: 4, earrings: 2, eyewear: 0, bag: 1, neckwear: 3 });
    chooseWardrobeItem(style, "eyewear", 1);
    expect(style).toMatchObject({ accessory: 0, earrings: 2, eyewear: 1, bag: 1, neckwear: 3 });
});
