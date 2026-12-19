import { expect, test } from "bun:test";
import { chooseHairstyle, fittedLook, offeredLook, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { accessoryFitting } from "../../client/render/avatar/avatar-study";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor, withOfflineSignature } from "../../client/render/avatar/avatar-signatures";
import { characters, chooseWardrobeItem, collectionClothes, collectionHair, defaultWardrobe, styleCollections, wardrobe, wardrobeFields, type Wardrobe } from "../../domain/characters";
import { makeGlb } from "../../../scripts/glb";

async function modelFor(index: number, style: Wardrobe = defaultWardrobe) {
    await loadSignatureMesh(signatureFor(index, style));
    return avatarModel(index, style);
}

test("each offered wardrobe choice changes actual avatar geometry or materials", async () => {
    // A dye shows only on its garment, so test it with that garment on.
    const garments: Partial<Record<keyof Wardrobe, Partial<Wardrobe>>> = {
        outerDye: { outerwear: 1 }, hatDye: { headwear: 3 }, shoeDye: { footwear: 1 },
    };
    let offered = 0;
    for (const field of wardrobeFields) {
        const base = { ...signatureWardrobe(0), ...garments[field] };
        if (!offeredLook("Rowan", base)) continue;
        const original = await modelFor(0, base);
        for (const value of wardrobe[field].keys()) {
            const variant = { ...base };
            if (field === "hairStyle") chooseHairstyle(0, variant, value);
            else chooseWardrobeItem(variant, field, value);
            if (Bun.deepEquals(variant, base) || !offeredLook("Rowan", variant)) continue;
            // "No extra accessory" explicitly keeps the signature's empty accessory slot.
            if (field === "accessory" && accessoryFitting(value) === "none") continue;
            offered++;
            expect(Bun.deepEquals(await modelFor(0, variant), original), `${field} ${value}`).toBe(false);
        }
    }
    expect(offered).toBeGreaterThan(wardrobeFields.length);
});

for (const [i, preset] of characters.entries()) {
    test(`${preset.name}: coat, hair and skin dyes repaint the signature look without new geometry`, async () => {
        const style = signatureWardrobe(i);
        const baseModel = await modelFor(i, style);
        const signature = baseModel[0]!;
        expect(signature.vertexColors?.length, preset.name).toBe(signature.vertices.length);
        expect(signature.paintMasks?.length, preset.name).toBe(signature.vertices.length);
        for (const [field, value] of [["coat", 2], ["hair", 2], ["skin", 2]] as const) {
            const dyedModel = avatarModel(i, { ...style, [field]: value });
            expect(dyedModel[0]!.vertices === signature.vertices).toBe(true);
            expect(dyedModel.some((part, p) => part.vertexColors?.some((channel, index) =>
                channel !== baseModel[p]?.vertexColors?.[index],
            )), `${preset.name} ${field}`).toBe(true);
        }
    });
}

test("all exported base characters have finite, nondegenerate shaded faces", async () => {
    for (const [i, preset] of characters.entries()) {
        const model = await modelFor(i);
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

test("each character has a fitted Autumn Edit and can restore their signature mesh", async () => {
    const autumn = styleCollections[0];
    for (const [index, character] of characters.entries()) {
        const look = { ...defaultWardrobe, ...autumn.clothes, ...collectionHair(autumn, index) };
        const fittedAutumn = fittedLook(character.name, look);
        expect(fittedAutumn, character.name).toBeDefined();
        expect(signatureFor(index, look)).toBe(fittedAutumn!);
        const autumnModel = await modelFor(index, look);
        const [mesh] = autumnModel;
        const original = (await modelFor(index))[0]!;
        expect(mesh!.vertices).not.toBe(original.vertices);
        expect(signatureFor(index, defaultWardrobe)).toBe(fittedLook(character.name, defaultWardrobe)!);
        expect(avatarModel(index, defaultWardrobe)[0]).toBe(original);
        const dyed = { ...look, coat: 6, hair: 2 };
        const dyedModel = avatarModel(index, dyed);
        expect(dyedModel[0]!.vertices).toBe(mesh!.vertices);
        expect(dyedModel.some((part, p) => part.vertexColors !== autumnModel[p]?.vertexColors)).toBe(true);
        expect(avatarFaces([mesh!]).every(({ normal }) => normal.every(Number.isFinite))).toBe(true);
    }
});

// Builds every collection for every character, which took 6.4 s on a CI runner.
test("every style collection renders a fitted look with bounded geometry", async () => {
    for (const collection of styleCollections) {
        for (const [index, character] of characters.entries()) {
            const look = { ...defaultWardrobe, ...collectionClothes(collection, index), ...collectionHair(collection, index) };
            const sig = signatureFor(index, look);
            // A collection without a fitted look is not offered. A saved one renders as the signature look.
            expect(sig).toBe(fittedLook(character.name, look) ?? signatureFor(index, signatureWardrobe(index)));
            await withOfflineSignature(sig, () => {
                // Check the same faces a part at a time instead of retaining the entire raster.
                expect(avatarModel(index, look).every(part => avatarFaces([part]).every(({ normal, vertices }) =>
                    normal.every(Number.isFinite) && vertices.every(v => v.every(n => Number.isFinite(n) && Math.abs(n) < 5)),
                ))).toBe(true);
            });
        }
    }
}, 30_000);
