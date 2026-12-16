import { expect, test } from "bun:test";
import { fittedLook, offeredCast } from "../../client/render/avatar/avatar-cast";
import { fabricChoices, fabricKit } from "../../client/render/avatar/avatar-fabrics";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { spriteLook } from "../../client/render/avatar/avatar-bake";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, fabricVariants } from "../../domain/characters";

for (const [id, { name, group }] of characters.entries()) {
    if (group !== "Female") continue;
    test(`${name} can use each fabric palette without borrowing a face or a rig`, async () => {
        const seen = new Set<string>();
        for (const study of offeredCast.filter(row => row.character === name)) {
            const choices = fabricChoices(study);
            if (!choices) continue;
            const kit = decodeLook((await study.load()).default);
            const base = { ...defaultWardrobe, hairStyle: 12, independentHair: 1, footwear: 8 };
            study.dress(base);
            for (const { study: donor, index } of choices) {
                seen.add(donor.key);
                const style = { ...base, fabricVariant: index };
                expect(decodeWardrobe(encodeWardrobe(style))).toEqual(style);
                expect(fittedLook(name, style)).toBe(study.key);
                const result = fabricKit(study, kit, style);
                if (!index) {
                    expect(result).toBe(kit);
                    continue;
                }
                expect(spriteLook(id, base)).not.toBe(spriteLook(id, style));
                expect(result.some((part, i) => part.vertexColors?.some((color, j) =>
                    color.some((channel, k) => channel !== kit[i]!.vertexColors![j]![k]))), study.key + " → " + donor.key).toBeTrue();
                result.forEach((part, i) => {
                    expect(part.vertices).toBe(kit[i]!.vertices);
                    expect(part.vertexColors!.every((color, j) => {
                        const [, hair, skin] = part.paintMasks![j]!;
                        return hair || skin || part.binding === "boot" ? color === kit[i]!.vertexColors![j] :
                            color.every(value => Number.isFinite(value) && value >= 0);
                    })).toBeTrue();
                });
            }
        }
        expect(seen).toEqual(new Set(fabricVariants.slice(1)));
    });
}

test("old outfits use the original fabric and reject unknown palettes", () => {
    const { fabricVariant, ...slots } = defaultWardrobe;
    expect(decodeWardrobe({ version: 2, slots })?.fabricVariant).toBe(fabricVariant);
    expect(decodeWardrobe({ version: 2, slots: { ...slots, fabricVariant: fabricVariants.length } })).toBeUndefined();
});
