import { expect, test } from "bun:test";
import { avatarModel } from "./avatar-models";
import { avatarFaces } from "./avatar-render";
import { isMiraSignature } from "./mira-model";
import { characters, defaultWardrobe, wardrobeFields, type Wardrobe } from "./characters";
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

test("Mira keeps the illustrated geometry when recolored and can switch to editable features", () => {
    const signature = avatarModel(2, defaultWardrobe)[0]!;
    expect(signature.vertexColors?.length).toBe(signature.vertices.length);
    const recolored = avatarModel(2, { ...defaultWardrobe, coat: 2 })[0]!;
    expect(recolored.vertices === signature.vertices).toBe(true);
    expect(recolored.vertexColors?.some((rgb, index) =>
        rgb.some((value, channel) => value !== signature.vertexColors?.[index]?.[channel]),
    )).toBe(true);
    const custom = { ...defaultWardrobe, hairStyle: 4 };
    expect(isMiraSignature(2, custom)).toBe(false);
    expect(avatarModel(2, custom).every(({ vertexColors }) => vertexColors === undefined)).toBe(true);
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
        if (preset.name === "Mira") {
            const primitive = metadata.meshes[0].primitives[0];
            expect(primitive.attributes.COLOR_0).toBeNumber();
            expect(primitive.indices).toBeNumber();
        }
    }
});
