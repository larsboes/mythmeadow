import { expect, test } from "bun:test";
import { castStudy, offeredCast, offeredLook, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { characters, chooseWardrobeItem, defaultWardrobe, outfitBottoms, wardrobe } from "../../domain/characters";
import { type Mesh } from "../../client/render/mesh";

// The bottoms drawn in code. avatar-borrowed.test.ts covers those of other outfits.
const drawnBottoms = wardrobe.bottom.length - outfitBottoms.length;

// Serializing typed arrays as objects repeats every numeric key. Compare the same values in vertex order.
const positions = (mesh: Mesh) => Array.from(mesh.vertices);
const finiteFaces = (model: Mesh[]) => model.every(part => avatarFaces([part]).every(face => face.normal.every(Number.isFinite)));

for (const name of ["Mira", "Kit", "Mei", "Linnea"]) {
    const wearer = characters.findIndex(row => row.name === name);

    test(`${name} can distinguish each offered top, outer layer and one-piece`, async () => {
        const base = signatureWardrobe(wearer);
        for (const field of ["top", "outerwear", "onePiece"] as const) {
            const shapes = new Set<bigint>();
            for (const index of wardrobe[field].keys()) {
                const mix = { ...base };
                chooseWardrobeItem(mix, field, index);
                if (!offeredLook(name, mix)) continue;
                await loadSignatureMesh(signatureFor(wearer, mix));
                const model = avatarModel(wearer, mix);
                expect(finiteFaces(model)).toBeTrue();
                const shape = Bun.hash.wyhash(JSON.stringify(model.map(mesh =>
                    [mesh.color, positions(mesh), Array.from(mesh.vertexColors ?? [])])));
                expect(shapes.has(shape), `${field}:${index}`).toBeFalse();
                shapes.add(shape);
            }
            expect(shapes.size, field).toBeGreaterThan(0);
        }
    });

    test(`${name} keeps her fitted head, sleeves and shoes when swapping bottoms`, async () => {
        const style = signatureWardrobe(wearer);
        const key = signatureFor(wearer, style)!;
        await loadSignatureMesh(key);
        const kit = signatureParts(key, style);
        for (let bottom = 1; bottom < drawnBottoms; bottom++) {
            const pairs = new Set<string>();
            for (let footwear = 1; footwear < wardrobe.footwear.length; footwear++) {
                const mix = { ...style, bottom, footwear };
                expect(signatureFor(wearer, mix)).toBe(key);
                const parts = signatureParts(key, mix);
                expect(parts[0]).toBe(kit[0]);
                expect(parts.find(m => m.binding === "arm")).toBe(kit.find(m => m.binding === "arm"));
                expect(parts.filter(m => m.binding === "skirt")).toHaveLength(bottom === 1 ? 1 : 0);
                const shoes = parts.filter(m => m.binding === "boot");
                expect(shoes.length).toBeGreaterThan(0);
                pairs.add(JSON.stringify(shoes.map(positions)));
                const lower = parts.filter(m => !kit.includes(m));
                expect(finiteFaces(lower)).toBeTrue();
                if (wardrobe.bottom[bottom] === "Trousers") {
                    const legs = lower.filter(m => m.binding === "leg");
                    // The exposed ankle must not extend up through the trouser calf.
                    for (const leg of legs.filter(m => m.paintMasks)) {
                        expect(leg.vertices.every((n, i) => i % 3 !== 1 || n < .32)).toBeTrue();
                    }
                    const cuffs = legs.filter(m => !m.paintMasks && m.vertices.some((v, i) => i % 3 === 1 && v < .94));
                    expect(cuffs.length).toBeGreaterThanOrEqual(2);
                    for (const cuff of cuffs) {
                        expect(cuff.vertices.every((v, i) => i % 3 !== 0 || v * cuff.vertices[0]! > 0)).toBeTrue();
                    }
                }
            }
            expect(pairs.size).toBe(wardrobe.footwear.length - 1);
        }
        expect(signatureParts(key, style)).toEqual(kit);
    });

    test(`${name} wears each outer layer over dyed, moving separates`, async () => {
        const style = signatureWardrobe(wearer);
        const key = signatureFor(wearer, style)!;
        await loadSignatureMesh(key);
        chooseWardrobeItem(style, "hairStyle", 12);
        for (let outerwear = 1; outerwear < wardrobe.outerwear.length; outerwear++) {
            const mix = { ...style, outerwear, outerDye: 4, bottom: 1, trousers: 4, footwear: 8,
                hairLength: 4, volume: 4, skin: 1, waist: 8, hips: 4, flare: 4, skirtFinish: 2 };
            expect(signatureFor(wearer, mix)).toBe(key);
            const parts = avatarModel(wearer, mix);
            const layer = parts.filter(m => m.binding === "coat");
            expect(layer.length).toBeGreaterThan(0);
            const skirt = parts.find(m => m.binding === "skirt")!;
            expect(skirt.color).toBe("#6d262c");
            const joints = castStudy(key)!.recipe.joints;
            for (const i of gaitFrames) {
                const posed = poseAvatar([...layer, skirt], gaitPose("run", i), joints);
                expect(posed.every(m => m.vertices.every(Number.isFinite))).toBeTrue();
                expect(posed.at(-1)!.vertices.some((v, j) => Math.abs(v - skirt.vertices[j]!) > .01)).toBeTrue();
            }
        }
    });

    test(`${name} keeps salon cuts and dyes on shared separates`, () => {
        for (const study of offeredCast.filter(row => row.character === name && row.separates)) {
            const style = { ...defaultWardrobe };
            study.dress(style);
            chooseWardrobeItem(style, "hairStyle", 3);
            for (let bottom = 1; bottom < drawnBottoms; bottom++) {
                const mix = { ...style, bottom, footwear: 8, trousers: 4, shoeDye: 2 };
                expect(study.fits(mix), study.key).toBeTrue();
                expect(signatureFor(wearer, mix)).toBe(study.key);
                expect(study.fits({ ...mix, eyewear: 1 })).toBeFalse();
            }
        }
    });
}
