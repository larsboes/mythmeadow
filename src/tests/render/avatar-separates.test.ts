import { expect, test } from "bun:test";
import { offeredCollection, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { characters, chooseWardrobeItem, defaultWardrobe, styleCollections, wardrobe } from "../../domain/characters";
import { v3 } from "./mesh-tuples";

for (const name of ["Mira", "Kit", "Mei", "Linnea"]) {
    const wearer = characters.findIndex(row => row.name === name);

    test(`${name} can distinguish each illustrated top, outer layer and one-piece`, async () => {
        for (const field of ["top", "outerwear", "onePiece"] as const) {
            // The first Nordic slot ends the illustrated collection. Fitted cuts have their own tests.
            const limit = field === "top" ? wardrobe.top.indexOf("Fjord cashmere") : wardrobe[field].length;
            const shapes = new Set<bigint>();
            for (let index = 0; index < limit; index++) {
                const personal = styleCollections[3];
                if (field === "top" && index === personal.clothes.top && !offeredCollection(name, personal)) continue;
                const mix = { ...defaultWardrobe, bottom: 2 };
                chooseWardrobeItem(mix, field, index);
                await loadSignatureMesh(signatureFor(wearer, mix)!);
                const model = avatarModel(wearer, mix);
                expect(avatarFaces(model).every(face => face.normal.every(Number.isFinite))).toBeTrue();
                const shape = Bun.hash.wyhash(JSON.stringify(model.map(mesh => [mesh.color, mesh.vertices])));
                expect(shapes.has(shape), `${field}:${index}`).toBeFalse();
                shapes.add(shape);
            }
        }
    });

    test(`${name} wears a single illustrated bottom and every shoe has a distinct shape`, async () => {
        const style = signatureWardrobe(wearer);
        for (let bottom = 1; bottom < wardrobe.bottom.length; bottom++) {
            const pairs = new Set<string>();
            for (let footwear = 1; footwear < wardrobe.footwear.length; footwear++) {
                const mix = { ...style, bottom, footwear };
                const key = signatureFor(wearer, mix)!;
                await loadSignatureMesh(key);
                const model = avatarModel(wearer, mix);
                const [, ...parts] = model;
                expect(avatarFaces(model).every(face => face.normal.every(Number.isFinite))).toBeTrue();
                const skirts = parts.filter(mesh => mesh.vertexColors && v3(mesh.vertices).length > 500 &&
                    v3(mesh.vertices).every(([, y]) => y <= 2));
                expect(skirts).toHaveLength(bottom === 1 ? 1 : 0);
                if (wardrobe.bottom[bottom] === "Trousers") {
                    const legs = parts.filter(mesh => v3(mesh.vertices).some(([, y]) => y > 1.3) && v3(mesh.vertices).some(([, y]) => y < .94));
                    expect(legs.length).toBeGreaterThanOrEqual(2);
                }
                const shoes = parts.filter(part => v3(part.vertices).every(([, y]) => y < .94));
                expect(shoes.length).toBeGreaterThanOrEqual(4);
                expect(shoes.every(mesh => v3(mesh.vertices).every(v => v.every(Number.isFinite)))).toBeTrue();
                pairs.add(JSON.stringify(shoes.map(mesh => mesh.vertices)));
            }
            expect(pairs.size).toBe(wardrobe.footwear.length - 1);
        }
    });
}
