import { expect, test } from "bun:test";
import { fittedLook, fittedWardrobe, offeredCast, offeredLook, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { characters, collectionWardrobe, styleCollections } from "../../domain/characters";

test("saved wardrobes without a fitted look migrate to the signature look and keep personal colors and fit", () => {
    for (const [appearance, { name }] of characters.entries()) {
        const signature = signatureWardrobe(appearance);
        expect(fittedWardrobe(appearance, signature)).toBe(signature);
        const saved = { ...signature, hairStyle: 2, headwear: 3, bag: 1, skin: 2, hair: 5, eyes: 2, stature: 1 };
        expect(fittedLook(name, saved), name).toBeUndefined();
        const migrated = fittedWardrobe(appearance, saved);
        expect(fittedLook(name, migrated), name).toBeDefined();
        expect(migrated, name).toEqual({ ...signature, skin: 2, hair: 5, eyes: 2, stature: 1 });
        for (const collection of styleCollections) {
            const style = fittedWardrobe(appearance, collectionWardrobe(collection, appearance));
            expect(fittedLook(name, style), `${name} ${collection.id}`).toBeDefined();
        }
    }
});

test("the offer follows the cast: every offered row is reachable and the retired row is not", () => {
    for (const row of offeredCast) {
        const style = signatureWardrobe(characters.findIndex(c => c.name === row.character));
        row.dress(style);
        expect(offeredLook(row.character, style), row.key).toBe(row.key);
    }
    const kit = characters.findIndex(c => c.name === "Kit");
    const personal = collectionWardrobe(styleCollections.find(set => set.id === "personal")!, kit);
    expect(fittedLook("Kit", personal)).toBe("kit-evening");
    expect(offeredLook("Kit", personal)).toBeUndefined();
});
