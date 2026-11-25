import { mkdir } from "node:fs/promises";
import { avatarModel } from "../avatar-models";
import { characters } from "../characters";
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
