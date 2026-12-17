import { expect, test } from "bun:test";
import { castEnabled, fittedLook } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor, signatureParts, withOfflineSignature } from "../../client/render/avatar/avatar-signatures";
import { characters, collectionClothes, collectionHair, defaultWardrobe, styleCollections, wardrobe, wardrobeFields, type Wardrobe } from "../../domain/characters";
import { makeGlb } from "../../../scripts/glb";
import { faceCount, vertexCount } from "../../client/render/mesh";
import { v3 } from "./mesh-tuples";

async function modelFor(index: number, style: Wardrobe = defaultWardrobe) {
    await loadSignatureMesh(signatureFor(index, style)!);
    return avatarModel(index, style);
}

test("each wardrobe control changes actual avatar geometry or materials", async () => {
    const alternate: Partial<Wardrobe> = { headwear: 2, trousers: 2, top: 2, accessory: 2 };
    const fits: Partial<Record<keyof Wardrobe, Partial<Wardrobe>>> = {
        outerDye: { outerwear: 1 }, hatDye: { headwear: 3 },
    };
    for (const field of wardrobeFields) {
        const base = { ...defaultWardrobe, ...fits[field] };
        const value = alternate[field] ?? 1;
        const original = await modelFor(0, base);
        const variant = await modelFor(0, { ...base, [field]: value });
        expect(Bun.deepEquals(variant, original), field).toBe(false);
    }
});

for (const [i, preset] of characters.entries()) {
    test(`${preset.name}: all wardrobe options keep the illustrated base and its original texture coordinates`, async () => {
        const baseModel = await modelFor(i);
        const signature = baseModel[0]!;
        expect(signature.vertexColors?.length, preset.name).toBe(signature.vertices.length);
        expect(signature.paintMasks?.length, preset.name).toBe(signature.vertices.length);
        for (const [field, value] of [["coat", 2], ["hair", 2], ["skin", 2]] as const) {
            const dyedModel = avatarModel(i, { ...defaultWardrobe, [field]: value });
            expect(dyedModel[0]!.vertices === signature.vertices).toBe(true);
            expect(dyedModel.some((part, p) => part.vertexColors?.some((channel, index) =>
                channel !== baseModel[p]?.vertexColors?.[index],
            )), `${preset.name} ${field}`).toBe(true);
        }
        // The study can replace the default. Overlay paint must still refer to the illustration.
        await loadSignatureMesh(signatureFor(i)!);
        const drawing = signatureParts(signatureFor(i)!, defaultWardrobe)[0]!;
        for (const field of wardrobeFields) {
            for (const value of wardrobe[field].keys()) {
                const candidate = { ...defaultWardrobe, [field]: value };
                if (signatureFor(i, candidate) !== preset.name.toLowerCase()) continue;
                const mesh = avatarModel(i, candidate)[0]!;
                expect(faceCount(mesh), `${preset.name} ${field} ${value}`).toBeGreaterThan(faceCount(drawing) * .80);
                expect(mesh.paintMasks === drawing.paintMasks).toBe(true);
                expect((mesh.textureVertices ?? mesh.vertices) === drawing.vertices).toBe(true);
            }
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
        const name = character.name.toLowerCase() as Lowercase<typeof character.name>;
        const look = { ...defaultWardrobe, ...autumn.clothes, ...collectionHair(autumn, index) };
        const fittedAutumn = castEnabled(name) ? fittedLook(character.name, look) : undefined;
        expect(signatureFor(index, look)).toBe(fittedAutumn ?? `${name}-autumn`);
        const autumnModel = await modelFor(index, look);
        const [mesh] = autumnModel;
        const original = (await modelFor(index))[0]!;
        expect(mesh!.vertices).not.toBe(original.vertices);
        const fitted = castEnabled(name) ? fittedLook(characters[index]!.name, defaultWardrobe) : undefined;
        expect(signatureFor(index, defaultWardrobe)).toBe(fitted ?? name);
        expect(avatarModel(index, defaultWardrobe)[0]).toBe(original);
        const dyed = { ...look, coat: 6, hair: 2 };
        const dyedModel = avatarModel(index, dyed);
        expect(dyedModel[0]!.vertices).toBe(mesh!.vertices);
        expect(dyedModel.some((part, p) => part.vertexColors !== autumnModel[p]?.vertexColors)).toBe(true);
        expect(signatureFor(index, { ...look, top: 0, footwear: 2, headwear: 0, hairStyle: 0 })).toBe(name);
        expect(avatarFaces([mesh!]).every(({ normal }) => normal.every(Number.isFinite))).toBe(true);
    }
});

test("personal outfits have their own fitted mesh and keep it through face and hair edits", async () => {
    const collection = styleCollections[3];
    for (const [index, character] of characters.entries()) {
        const name = character.name.toLowerCase();
        const look: Wardrobe = { ...defaultWardrobe, ...collectionClothes(collection, index), ...collectionHair(collection, index) };
        // Exercise the illustrated mesh even when a fitted Blender personal rig (Seed Faire, River Festival) is present.
        if (castEnabled(name) && fittedLook(character.name, look)) look.hairStyle = 0;
        const key = signatureFor(index, look);
        expect(key === `${name}-personal`).toBe(true);
        const [mesh] = await modelFor(index, look);
        expect(mesh!.vertices).not.toBe((await modelFor(index))[0]!.vertices);
        expect(avatarFaces([mesh!]).every(({ normal }) => normal.every(Number.isFinite))).toBe(true);
        const dyed = avatarModel(index, { ...look, coat: 4 })[0]!;
        expect(dyed.vertices).toBe(mesh!.vertices);
        const edited = avatarModel(index, { ...look, hairStyle: 2, eyes: 3, marks: 1, eyewear: 1 });
        expect(edited[0]!.textureVertices).toBe(mesh!.vertices);
        expect(faceCount(edited[0]!)).toBeGreaterThan(faceCount(mesh!) * .8);
        expect(edited.length).toBeGreaterThan(1);
    }
});

test("procedural garment shells have outward normals on both the front and back", async () => {
    const outfits = [{ top: 6 }, { top: 9 }, { top: 10 }, { top: 12 }, { top: 13 }, { top: 1, outerwear: 1 }];
    const band = .035;
    for (const outfit of outfits) {
        const [, ...parts] = await modelFor(0, { ...defaultWardrobe, ...outfit });
        const shell = parts.find((part) => part.vertexColors && vertexCount(part) > 500);
        expect(shell).toBeDefined();
        const vertices = v3(shell!.vertices), normals = v3(shell!.normals);
        expect(normals?.length).toBe(vertices.length);
        for (const side of [-1, 1]) {
            const facing = vertices.flatMap(([x, y, z], i) =>
                Math.abs(x) < band && y > 1.8 && y < 2.4 && z * side > .16 ? [normals![i]![2] * side] : []);
            expect(facing.length).toBeGreaterThan(0);
            expect(facing.reduce((sum, normal) => sum + normal, 0) / facing.length).toBeGreaterThan(0);
        }
    }
});

// Builds every collection for every character, which took 6.4 s on a CI runner.
test("all curated style collections use fitted hatless meshes with bounded geometry", async () => {
    for (const collection of styleCollections) {
        for (const [index, character] of characters.entries()) {
            const look = { ...defaultWardrobe, ...collectionClothes(collection, index), ...collectionHair(collection, index) };
            const sig = signatureFor(index, look);
            const expected = castEnabled(character.name) ? fittedLook(character.name, look) : undefined;
            if (expected) {
                expect(sig).toBe(expected);
            } else {
                expect(sig === `${character.name.toLowerCase()}-autumn` || sig === `${character.name.toLowerCase()}-personal`).toBe(true);
            }
            await withOfflineSignature(sig!, () => {
                // Check the same faces a part at a time instead of retaining the entire raster.
                expect(avatarModel(index, look).every(part => avatarFaces([part]).every(({ normal, vertices }) =>
                    normal.every(Number.isFinite) && vertices.every(v => v.every(n => Number.isFinite(n) && Math.abs(n) < 5)),
                ))).toBe(true);
            });
        }
    }
}, 30_000);
