import { expect, test } from "bun:test";
import { avatarModel } from "./avatar-models";
import { avatarFaces } from "./avatar-render";
import { signatureFor } from "./avatar-signatures";
import { characters, defaultWardrobe, styleCollections, wardrobe, wardrobeFields, type Wardrobe } from "./characters";
import { makeGlb } from "./scripts/glb";

test("each wardrobe control changes actual avatar geometry or materials", () => {
    const original = JSON.stringify(avatarModel(0));
    const alternate: Partial<Wardrobe> = { headwear: 5, trousers: 2, top: 2 };
    for (const field of wardrobeFields) {
        const value = alternate[field] ?? 1;
        const variant = JSON.stringify(avatarModel(0, { ...defaultWardrobe, [field]: value }));
        expect(variant === original, field).toBe(false);
    }
});

test("all wardrobe options keep the illustrated base and its original texture coordinates", () => {
    for (const [i, preset] of characters.entries()) {
        const signature = avatarModel(i, defaultWardrobe)[0]!;
        expect(signature.vertexColors?.length, preset.name).toBe(signature.vertices.length);
        expect(signature.paintMasks?.length, preset.name).toBe(signature.vertices.length);
        for (const [field, value] of [["coat", 2], ["hair", 2], ["skin", 2]] as const) {
            const dyed = avatarModel(i, { ...defaultWardrobe, [field]: value })[0]!;
            expect(dyed.vertices === signature.vertices).toBe(true);
            expect(dyed.vertexColors?.some((rgb, index) =>
                rgb.some((channel, j) => channel !== signature.vertexColors?.[index]?.[j]),
            ), `${preset.name} ${field}`).toBe(true);
        }
        for (const field of wardrobeFields) {
            for (const value of wardrobe[field].keys()) {
                const mesh = avatarModel(i, { ...defaultWardrobe, [field]: value })[0]!;
                expect(mesh.faces.length, `${preset.name} ${field} ${value}`).toBeGreaterThan(signature.faces.length * .80);
                expect(mesh.paintMasks === signature.paintMasks).toBe(true);
                expect((mesh.textureVertices ?? mesh.vertices) === signature.vertices).toBe(true);
            }
        }
    }
});

test("all exported base characters have finite, nondegenerate shaded faces", () => {
    for (const [i, preset] of characters.entries()) {
        const model = avatarModel(i);
        const faces = avatarFaces(model);
        expect(faces.length).toBeGreaterThan(1200);
        expect(faces.every(({ normal, normals, vertices }) =>
            [normal, ...normals, ...vertices].every((point) => point.every(Number.isFinite)),
        )).toBe(true);
        const glb = makeGlb(preset.name, model, "test");
        expect(glb.readUInt32LE(0)).toBe(0x46546c67);
        expect(glb.readUInt32LE(8)).toBe(glb.length);
        const end = 20 + glb.readUInt32LE(12);
        const metadata = JSON.parse(glb.subarray(20, end).toString());
        expect(metadata.nodes[0].name).toBe(preset.name);
        expect(metadata.buffers[0].byteLength).toBe(glb.length - end - 8);
        const primitive = metadata.meshes[0].primitives[0];
        expect(primitive.attributes.COLOR_0).toBeNumber();
        expect(primitive.indices).toBeNumber();
    }
});

test("Mira's Autumn Edit keeps its fitted mesh when dyed and follows individual wardrobe choices", () => {
    const mira = characters.findIndex(({ name }) => name === "Mira");
    const autumn = styleCollections[0];
    const look = { ...defaultWardrobe, ...autumn.clothes, ...autumn.hair };
    expect(signatureFor(mira, look)).toBe("mira-autumn");
    const [mesh] = avatarModel(mira, look);
    expect(mesh!.vertices).not.toBe(avatarModel(mira)[0]!.vertices);
    const dyed = { ...look, coat: 6, hair: 2 };
    expect(signatureFor(mira, dyed)).toBe("mira-autumn");
    expect(avatarModel(mira, dyed)[0]!.vertices).toBe(mesh!.vertices);
    expect(avatarModel(mira, dyed)[0]!.vertexColors).not.toBe(mesh!.vertexColors);
    expect(signatureFor(mira, { ...look, footwear: 2 })).toBe("mira");
    expect(avatarFaces([mesh!]).every(({ normal }) => normal.every(Number.isFinite))).toBe(true);
});
