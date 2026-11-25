import { mkdir } from "node:fs/promises";
import { avatarModel } from "../avatar-models";
import { characters, defaultWardrobe, styleCollections } from "../characters";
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
const mira = characters.findIndex(({ name }) => name === "Mira");
await Bun.write(new URL("mira-autumn.glb", out), makeGlb("Mira Autumn Edit",
    avatarModel(mira, { ...defaultWardrobe, ...autumn.clothes, ...autumn.hair }), "Fablefurrow character models"));
