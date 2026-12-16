import { expect, test } from "bun:test";
import { signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { characters, wardrobe } from "../../domain/characters";

for (const name of ["Mira", "Kit", "Mei", "Linnea"]) {
    test(`${name} wears a single illustrated bottom and every shoe has a distinct shape`, async () => {
        const wearer = characters.findIndex(row => row.name === name);
        const style = signatureWardrobe(wearer);
        for (const bottom of [1, 2]) {
            const pairs = new Set<string>();
            for (let footwear = 1; footwear < wardrobe.footwear.length; footwear++) {
                const mix = { ...style, bottom, footwear };
                const key = signatureFor(wearer, mix)!;
                await loadSignatureMesh(key);
                const model = avatarModel(wearer, mix);
                const [, ...parts] = model;
                expect(avatarFaces(model).every(face => face.normal.every(Number.isFinite))).toBeTrue();
                const skirts = parts.filter(mesh => mesh.vertexColors && mesh.vertices.length > 500 &&
                    mesh.vertices.every(([, y]) => y <= 2));
                expect(skirts).toHaveLength(bottom === 1 ? 1 : 0);
                const shoes = parts.filter(part => part.vertices.every(([, y]) => y < .94));
                expect(shoes.length).toBeGreaterThanOrEqual(4);
                expect(shoes.every(mesh => mesh.vertices.every(v => v.every(Number.isFinite)))).toBeTrue();
                pairs.add(JSON.stringify(shoes.map(mesh => mesh.vertices)));
            }
            expect(pairs.size).toBe(wardrobe.footwear.length - 1);
        }
    });
}
