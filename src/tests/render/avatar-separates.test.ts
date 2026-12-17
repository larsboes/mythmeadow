import { expect, test } from "bun:test";
import { castEnabled, castStudy, offeredCast, offeredCollection, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { avatarFaces } from "../../client/render/avatar/avatar-render";
import { loadSignatureMesh, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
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
                const mix = { ...defaultWardrobe, bottom: 2, eyewear: 1 };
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

    test(`${name} keeps her fitted head, sleeves and shoes when swapping bottoms`, async () => {
        if (!castEnabled(name)) return;
        const style = signatureWardrobe(wearer);
        const key = signatureFor(wearer, style)!;
        await loadSignatureMesh(key);
        const kit = signatureParts(key, style);
        for (let bottom = 1; bottom < wardrobe.bottom.length; bottom++) {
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
        if (!castEnabled(name)) return;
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
            for (let bottom = 1; bottom < wardrobe.bottom.length; bottom++) {
                const mix = { ...style, bottom, footwear: 8, trousers: 4, shoeDye: 2 };
                expect(study.fits(mix), study.key).toBeTrue();
                if (castEnabled(name)) expect(signatureFor(wearer, mix)).toBe(study.key);
                expect(study.fits({ ...mix, eyewear: 1 })).toBeFalse();
            }
        }
    });

    test(`${name} wears a single illustrated bottom and every shoe has a distinct shape`, async () => {
        // Glasses force the illustrated path even when a fitted separate exists.
        const style = { ...signatureWardrobe(wearer), eyewear: 1 };
        for (let bottom = 1; bottom < wardrobe.bottom.length; bottom++) {
            const pairs = new Set<string>();
            for (let footwear = 1; footwear < wardrobe.footwear.length; footwear++) {
                const mix = { ...style, bottom, footwear };
                const key = signatureFor(wearer, mix)!;
                expect(castStudy(key)).toBeUndefined();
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
