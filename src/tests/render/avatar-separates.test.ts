import { expect, test } from "bun:test";
import { offeredCollection, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { characters, chooseWardrobeItem, defaultWardrobe, styleCollections, wardrobe } from "../../domain/characters";
import { vertexCount, type Mesh } from "../../client/render/mesh";

// Serializing typed arrays as objects repeats every numeric key. Compare the same values in vertex order.
const positions = (mesh: Mesh) => Array.from(mesh.vertices);
const finiteFaces = (model: Mesh[]) => model.every(part => avatarFaces([part]).every(face => face.normal.every(Number.isFinite)));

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
                expect(finiteFaces(model)).toBeTrue();
                const shape = Bun.hash.wyhash(JSON.stringify(model.map(mesh => [mesh.color, positions(mesh)])));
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
                expect(finiteFaces(model)).toBeTrue();
                const heights = parts.map(mesh => {
                    let min = Infinity, max = -Infinity;
                    for (let i = 1; i < mesh.vertices.length; i += 3) {
                        min = Math.min(min, mesh.vertices[i]!);
                        max = Math.max(max, mesh.vertices[i]!);
                    }
                    return { mesh, min, max };
                });
                const skirts = heights.filter(({ mesh, max }) => mesh.vertexColors && vertexCount(mesh) > 500 && max <= 2);
                expect(skirts).toHaveLength(bottom === 1 ? 1 : 0);
                if (wardrobe.bottom[bottom] === "Trousers") {
                    const legs = heights.filter(({ min, max }) => max > 1.3 && min < .94);
                    expect(legs.length).toBeGreaterThanOrEqual(2);
                }
                const shoes = heights.filter(({ max }) => max < .94).map(({ mesh }) => mesh);
                expect(shoes.length).toBeGreaterThanOrEqual(4);
                expect(shoes.every(mesh => mesh.vertices.every(Number.isFinite))).toBeTrue();
                pairs.add(JSON.stringify(shoes.map(positions)));
            }
            expect(pairs.size).toBe(wardrobe.footwear.length - 1);
        }
    });
}
