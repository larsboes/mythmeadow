import { mkdir } from "node:fs/promises";
import { avatarModel } from "../avatar-models";
import { characters, collectionHair, defaultWardrobe, styleCollections } from "../characters";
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

const autumn = styleCollections[0];
for (const [index, character] of characters.entries()) {
    const name = character.name.toLowerCase();
    const look = { ...defaultWardrobe, ...autumn.clothes, ...collectionHair(autumn, index) };
    await Bun.write(new URL(`${name}-autumn.glb`, out), makeGlb(`${character.name} Autumn Edit`,
        avatarModel(index, look), "Fablefurrow character models"));
}
