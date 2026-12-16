/** Run `bun scripts/export-avatars.ts` for standalone GLBs. The game reads the source meshes directly. */
import { mkdir } from "node:fs/promises";
import { avatarModel } from "../src/client/render/avatar/avatar-models";
import { signatureFor, withOfflineSignature } from "../src/client/render/avatar/avatar-signatures";
import { characters, collectionClothes, collectionHair, collectionName, defaultWardrobe, styleCollections } from "../src/domain/characters";
import { makeGlb } from "./glb";

const out = new URL("../dist/characters/", import.meta.url);
await mkdir(out, { recursive: true });

for (const [index, character] of characters.entries()) {
    const name = character.name.toLowerCase();
    for (const collection of [undefined, styleCollections[0], styleCollections[3]]) {
        const style = collection ? { ...defaultWardrobe, ...collectionClothes(collection, index), ...collectionHair(collection, index) }
            : defaultWardrobe;
        const file = collection ? `${name}-${collection.id}.glb` : `${name}.glb`;
        const label = !collection ? character.name : collection.id === "autumn" ? `${character.name} Autumn Edit`
            : `${character.name} — ${collectionName(collection, index)}`;
        const signature = signatureFor(index, style);
        if (!signature) throw new Error(`Missing signature for ${file}`);
        const bytes = await withOfflineSignature(signature, () =>
            makeGlb(label, avatarModel(index, style), "Mythmeadow character models"));
        await Bun.write(new URL(file, out), bytes);
        console.info(`Wrote dist/characters/${file}`);
    }
}
