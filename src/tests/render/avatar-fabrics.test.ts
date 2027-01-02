import { expect, test } from "bun:test";
import { fittedLook, offeredCast } from "../../client/render/avatar/avatar-cast";
import { fabricChoices, fabricKit } from "../../client/render/avatar/avatar-fabrics";
import { loadLook } from "../../client/render/avatar/avatar-look-loader";
import { spriteLook } from "../../client/render/avatar/avatar-bake";
import { characters, decodeWardrobe, defaultWardrobe, encodeWardrobe, fabricVariants } from "../../domain/characters";
import { v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

for (const [id, { name, group }] of characters.entries()) {
    if (group !== "Female") continue;
    test(`${name} can use each fabric palette without borrowing a face or a rig`, async () => {
        const seen = new Set<string>();
        for (const study of offeredCast.filter(row => row.character === name)) {
            const choices = fabricChoices(study);
            if (!choices) continue;
            const kit = await loadLook(await study.load());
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
                expect(result.some((part, i) => v3(part.vertexColors)?.some((color, j) =>
                    color.some((channel, k) => channel !== vec3At(kit[i]!.vertexColors!, j)[k]))), study.key + " → " + donor.key).toBeTrue();
                result.forEach((part, i) => {
                    expect(part.vertices).toBe(kit[i]!.vertices);
                    expect(v3(part.vertexColors!).every((color, j) => {
                        const [, hair, skin] = vec3At(part.paintMasks!, j);
                        const source = vec3At(kit[i]!.vertexColors!, j);
                        return hair || skin || part.binding === "boot" ? color.every((value, k) => value === source[k]) :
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
