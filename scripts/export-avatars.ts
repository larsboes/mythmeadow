import { mkdir } from "node:fs/promises";
import { avatarModel } from "../avatar-models";
import { characters, collectionClothes, collectionHair, collectionName, defaultWardrobe, styleCollections } from "../characters";
import { makeGlb } from "./glb";

const out = new URL("../art/characters/", import.meta.url);
await mkdir(out, { recursive: true });

for (const [index, character] of characters.entries()) {
    const name = character.name.toLowerCase();
    await Bun.write(
        new URL(`${name}.glb`, out),
        makeGlb(character.name, avatarModel(index), "Fablefurrow character models"),
    );
}

for (const collection of [styleCollections[0], styleCollections[3]]) {
    for (const [index, character] of characters.entries()) {
        const name = character.name.toLowerCase();
        const look = { ...defaultWardrobe, ...collectionClothes(collection, index), ...collectionHair(collection, index) };
        await Bun.write(new URL(`${name}-${collection.id}.glb`, out),
            makeGlb(collection.id === "autumn" ? `${character.name} Autumn Edit` :
                `${character.name} — ${collectionName(collection, index)}`, avatarModel(index, look), "Fablefurrow character models"));
    }
}
