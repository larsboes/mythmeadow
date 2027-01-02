import { expect, test } from "bun:test";
import { expectSole } from "./sole";
import { wearsSneakers } from "../../client/render/avatar/avatar-travel";
import * as scoutModule from "../../../art/characters/parts/looks/jun-scout";
import scoutRecipe from "../../../art/characters/jun-scout.json";
import * as orchardModule from "../../../art/characters/parts/looks/ren-orchard";
import orchardRecipe from "../../../art/characters/ren-orchard.json";
import * as keeperModule from "../../../art/characters/parts/looks/rowan-keeper";
import keeperRecipe from "../../../art/characters/rowan-keeper.json";
import { characters, collectionWardrobe, decodeWardrobe, defaultWardrobe, encodeWardrobe, readWardrobe, styleCollections, wardrobe } from "../../domain/characters";
import { limit, steps } from "../../domain/tailoring";
import { loadLook, readLook } from "../../client/render/avatar/avatar-look-loader";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { headings } from "../../client/render/avatar/heading";
import { avatarFaces, avatarRasterProjection } from "../../client/render/avatar/avatar-raster";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { bindings, poseAvatar } from "../../client/render/avatar/avatar-rig";
import { hasSignatureMesh, loadLookMeshes, signatureDyes, signatureFor, signatureParts, withOfflineSignature } from "../../client/render/avatar/avatar-signatures";
import { cast, castStudy, fittedLook, offeredLook, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { uv2, v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const scout = await readLook(scoutModule);
const orchard = await readLook(orchardModule);
const keeper = await readLook(keeperModule);

test("each cast row lists the optional panels in its own export", async () => {
    const core = new Set<string>([...bindings, "skirt"]);
    for (const { key, load, pieces } of cast) {
        const module = await load();
        const panels = [...new Set<string>(module.parts.map(part => part.piece))].filter(name => !core.has(name));
        expect(panels.sort(), key).toEqual(Object.keys(pieces).sort());
    }
});

/** One test per character keeps a walk over the whole cast within the time limit of a test. */
const names = characters.map(row => row.name);
const women = cast.filter(({ character }) => ["Mira", "Kit", "Mei", "Linnea"].includes(character));

test("the fitted profiles keep the chin forward and the lower lip behind the upper lip", async () => {
    for (const { key, load, recipe } of women) {
        const head = (await loadLook(await load())).find(part => part.binding === "body")!;
        const scale = recipe.shape.head_scale;
        // Sample the central strip in the unscaled head coordinates used by portrait.py.
        const points = v3(head.vertices);
        const depth = (height: number) => Math.max(...points
            .filter(([x, y]) => Math.abs(x) < .007 && Math.abs((y - 3.15) / scale + 3.15 - height) < .006)
            .map(([, , z]) => z / scale));
        const chin = depth(2.531), lower = depth(2.579), upper = depth(2.601), nose = depth(2.654);
        expect(chin, key).toBeGreaterThan(.202);
        expect(lower, key).toBeGreaterThan(chin + .01);
        expect(upper, key).toBeGreaterThan(lower + .004);
        expect(nose, key).toBeGreaterThan(upper + .01);
    }
});

test("River Festival leaves the throat open, dyes it with the face and shows the bow beyond the crown", async () => {
    const parts = await loadLook(await castStudy("mira-festival")!.load());
    const head = parts.find(part => part.binding === "body" && !part.panel)!;
    const jacket = parts.find(part => part.panel === "bolero")!;
    const trim = parts.find(part => part.panel === "sprigs")!;
    // In the V between the shirt leaves, only the neck should reach the center.
    const throat = ([x, y, z]: readonly [number, number, number]) =>
        Math.abs(x) < .02 && y > 2.536 && y < 2.57 && z > .065;
    expect(v3(jacket.vertices).some(throat)).toBeFalse();
    const exposed = v3(head.vertices).flatMap((v, i) => throat(v) ? [vec3At(head.paintMasks!, i)] : []);
    expect(exposed.length).toBeGreaterThan(0);
    for (const mask of exposed) expect(mask).toEqual([0, 0, 1]);
    const crown = Math.max(...v3(head.vertices).filter(([, y]) => y > 2.84).map(([x]) => x));
    expect(v3(trim.vertices).some(([x, y]) => y > 2.95 && x > crown + .025)).toBeTrue();
});

test("Mira’s and Mei’s fitted layers round into the waist and Mei’s trouser seat tapers into the thigh", async () => {
    for (const [key, panel] of [
        ["mira-promenade", "blouse"], ["mira-chic", "trench"], ["mira-festival", "bolero"],
        ["mei-archivist", "bodice"], ["mei-chic", "trench"], ["mei-faire", "blouse"],
    ] as const) {
        const kit = await loadLook(await castStudy(key)!.load());
        const top = kit.find(part => part.panel === panel)!;
        // A broad curve needs support on both sides of the peak, not a single projecting row.
        const front = (height: number, band: number) => Math.max(...v3(top.vertices)
            .filter(([x, y]) => Math.abs(x) < .14 && Math.abs(y - height) < band).map(v => v[2]));
        const peak = front(2.4, .06);
        for (const height of [2.35, 2.4, 2.45]) {
            expect(front(height, .013), key).toBeGreaterThan(.88 * peak);
        }
        if (key !== "mei-archivist" && key !== "mei-chic") continue; // The other cuts have skirts.
        const legs = kit.find(part => part.binding === "leg")!;
        const back = (height: number) => Math.max(...v3(legs.vertices)
            .filter(([, y]) => Math.abs(y - height) < .02).map(v => -v[2]));
        expect(back(1.72), key).toBeGreaterThan(back(1.62) + .01);
        expect(back(1.72), key).toBeGreaterThan(back(1.815));
    }
});

test.each(names)("%s plants both feet with flat trainers, open heels or separate walking boot treads", async name => {
    for (const study of cast.filter(row => row.character === name)) {
        const { key } = study;
        const kit = await loadLook(await study.load());
        // The pattern, not the wearer, determines the boot sole and arch.
        const pattern = "pattern" in study ? study.pattern : key;
        const walking = ["jun", "ren", "rowan"].includes(pattern.split("-")[0]!);
        for (const value of [-limit, 0, limit]) {
            const bootHeight = steps.indexOf(value);
            const style = { ...defaultWardrobe, bootHeight };
            study.dress(style);
            const boot = tailorFigure(study, kit, style).find(part => part.binding === "boot")!;
            const sneakers = wearsSneakers(style, key);
            if (walking) expect(sneakers, key).toBe(["jun-coast", "ren-sunday", "ren-promenade", "rowan-linen"].includes(pattern));
            const points = v3(boot.vertices);
            for (const side of [-1, 1]) {
                const foot = points.filter(([x]) => x * side > 0);
                const label = `${key} side=${side} bootHeight=${bootHeight}`;
                if (!walking || sneakers) {
                    expectSole(foot, sneakers, label);
                    continue;
                }
                // The low walking heel in footwear.py ends behind the first forefoot lug.
                const ground = foot.filter(([, y]) => Math.abs(y) < .0001).map(([, , z]) => z);
                expect(Math.min(...ground), label).toBeLessThan(-.10);
                expect(Math.max(...ground), label).toBeGreaterThan(.16);
                expect(Math.max(...ground.filter(z => z < .02)), label).toBeCloseTo(.006, 3);
                expect(Math.min(...ground.filter(z => z >= .02)), label).toBeCloseTo(.032, 3);
            }
        }
    }
});

test("the lower legs fit inside the shoes at both boot height settings", async () => {
    for (const key of ["kit-survey", "mira-study"] as const) {
        const study = castStudy(key)!;
        const kit = await loadLook(await study.load());
        for (const value of [-limit, limit]) {
            const style = { ...defaultWardrobe, bootHeight: steps.indexOf(value) };
            study.dress(style);
            const parts = tailorFigure(study, kit, style);
            const pants = v3(parts.find(part => part.binding === "leg")!.vertices);
            const boots = v3(parts.find(part => part.binding === "boot")!.vertices);
            const rim = Math.max(...boots.map(v => v[1]));
            const tucked = pants.filter(([, y]) => y <= rim);
            const label = `${key} height=${value}`;
            expect(tucked.length, label).toBeGreaterThan(0);
            // Check Kit’s ankles and Mira’s tucked trousers, including raised seams.
            for (const [x, , z] of tucked) {
                const dx = Math.abs(x) - study.recipe.shape.stance;
                expect(Math.hypot(dx / .09, z / .10), label).toBeLessThan(1);
            }
        }
    }
});

test("the Chic hem follows each rising knee while the belt and fasteners stay with the torso", async () => {
    const coats = cast.filter(study => "trench" in study.pieces);
    expect(coats.length).toBeGreaterThan(0);
    for (const { key, load, recipe } of coats) {
        const parts = await loadLook(await load());
        const shell = parts.find(part => part.panel === "trench")!;
        const clasp = parts.find(part => part.panel === "clasp")!;
        expect([shell.binding, clasp.binding], key).toEqual(["coat", "coat"]);
        const hem = Math.min(...v3(shell.vertices).map(v => v[1]));
        for (const gait of ["walk", "run"] as const) {
            for (const [frame, side] of [[2, 1], [6, -1]] as const) {
                const pose = gaitPose(gait, frame);
                const [raised, torso, hardware, fixed] = poseAvatar([
                    shell, { ...shell, binding: "body" }, clasp, { ...clasp, binding: "body" },
                ], pose, recipe.joints);
                const lift = (leg: number) => Math.max(...v3(shell.vertices).map(([x, y, z], i) =>
                    y < hem + .04 && x * leg > .1 && z > 0 ? vec3At(raised!.vertices, i)[1] - y : 0));
                expect(lift(side), key + pose).toBeGreaterThan(.03);
                expect(lift(side), key + pose).toBeGreaterThan(lift(-side));
                for (const [rest, moving, rigid] of [[shell, raised!, torso!], [clasp, hardware!, fixed!]] as const) {
                    const attached = v3(rest.vertices).every(([, y], i) => y < recipe.joints.hip + .2 ||
                        vec3At(moving.vertices, i).every((value, axis) => value === vec3At(rigid.vertices, i)[axis]));
                    expect(attached, key + pose).toBeTrue();
                }
            }
        }
    }
});

test.each(names)("replacing %s’s pins with a clip keeps the selected garment’s sleeve fit and dye", async name => {
    for (const { key, character, dress, pieces } of cast.filter(row => row.character === name)) {
        if (!("pins" in pieces) || !("sleeves" in pieces)) continue;
        const index = characters.findIndex(row => row.name === character);
        const sleeve = (ornament: number) => {
            const style = { ...defaultWardrobe, ornament, sleeve: 4, blouseDye: 3 };
            dress(style);
            const parts = signatureParts(key, style);
            expect(parts.some(part => part.panel === "pins")).toBe(!ornament);
            return avatarModel(index, style)[parts.findIndex(part => part.panel === "sleeves")]!;
        };
        const resident = hasSignatureMesh(key);
        await withOfflineSignature(key, () => {
            const pinned = sleeve(0), clipped = sleeve(1);
            expect(clipped.vertices, key).toEqual(pinned.vertices);
            expect(clipped.vertexColors, key).toEqual(pinned.vertexColors);
        });
        expect(hasSignatureMesh(key)).toBe(resident);
    }
});

test("saved outfits keep their fitted cut without extra jewelry and leave the look for unsupported accessories", () => {
    for (const { key, character, dress } of cast) {
        const style = { ...defaultWardrobe };
        dress(style);
        for (const [accessory, label] of wardrobe.accessory.entries()) {
            const saved = decodeWardrobe(encodeWardrobe({ ...style, accessory }))!;
            const selected = fittedLook(character, saved);
            expect(saved.accessory).toBe(accessory);
            if ([1, 2, 8, 9].includes(accessory)) expect(selected, `${key}: ${label}`).toBe(key);
            if (label === "Silver wristwatch") expect(selected, key).toBeUndefined();
        }
    }
});

test("scene builds share a decode without pinning its parts in the preview cache", async () => {
    const name = "rowan-keeper";
    const style = { ...defaultWardrobe, hair: 1 };
    const resident = hasSignatureMesh(name);
    const [a, b] = await Promise.all([loadLookMeshes(name), loadLookMeshes(name)]);
    expect(a.get(name)).toBe(b.get(name));
    expect(signatureParts(name, style, a).length).toBeGreaterThan(0);
    expect(hasSignatureMesh(name)).toBe(resident);
    await withOfflineSignature(name, () => {
        expect(signatureDyes(name, style, a)).toEqual(signatureDyes(name, style));
        expect(signatureParts(name, style, b)).toEqual(signatureParts(name, style));
    });
    expect(hasSignatureMesh(name)).toBe(resident);
});

test("offline visits preserve a borrowed mesh and release their own after an error", async () => {
    const name = "rowan-keeper";
    const resident = hasSignatureMesh(name);
    await expect(withOfflineSignature(name, async () => {
        await withOfflineSignature(name, () => expect(hasSignatureMesh(name)).toBeTrue());
        expect(hasSignatureMesh(name)).toBeTrue();
        throw new Error("failed export");
    })).rejects.toThrow("failed export");
    expect(hasSignatureMesh(name)).toBe(resident);
});

const castSpecs = [
    {
        character: "Jun", base: "jun", personal: "jun-rambler", key: "jun-scout", sentinel: "tunic",
        encoded: scout, joints: scoutRecipe.joints,
    },
    {
        character: "Ren", base: "ren", personal: "ren-promenade", key: "ren-orchard", sentinel: "jacket",
        encoded: orchard, joints: orchardRecipe.joints,
    },
    {
        character: "Rowan", base: "rowan", personal: "rowan-aviator", key: "rowan-keeper", sentinel: "overalls",
        encoded: keeper, joints: keeperRecipe.joints,
    },
] as const;

for (const spec of castSpecs) {
    const id = characters.findIndex(character => character.name === spec.character);
    const kit = decodeLook(spec.encoded);
    const study = castStudy(spec.key)!;

    test(`${spec.character} selects ${spec.key}, preserves compatible dyes and never offers an unfitted edit`, async () => {
        expect((await avatarTextureUrl(spec.key))?.endsWith(`${spec.key}-detail.webp`)).toBeTrue();
        const style = readWardrobe({ ...defaultWardrobe, hair: 5, skin: 2, coat: 2, sleeve: 6, bootHeight: 4, ornament: 2 });
        expect(fittedLook(spec.character, style)).toBe(spec.key);
        expect(signatureFor(id, style)).toBe(spec.key);
        for (const edit of [{ eyes: 2 }, { neckwear: 2 }]) {
            const mixed = { ...style, ...edit };
            expect(signatureFor(id, mixed)).toBe(spec.key);
            study.dress(mixed);
            expect(mixed).toEqual({ ...style, ...edit });
        }
        // An edit without a fitted look is not offered. A saved mix like it renders as the signature look.
        const signature = signatureFor(id, signatureWardrobe(id));
        for (const edit of [{ hairStyle: 2 }, { headwear: 3 }, { bag: 1 }]) {
            const mixed = { ...style, ...edit };
            expect(offeredLook(spec.character, mixed)).toBeUndefined();
            expect(signatureFor(id, mixed)).toBe(signature);
            study.dress(mixed);
            expect(mixed).toEqual(style);
        }
        for (const [collection, key] of [
            [styleCollections[0], `${spec.base}-chic`],
            [styleCollections[3], spec.personal],
        ] as const) {
            const preset = collectionWardrobe(collection, id);
            expect(signatureFor(id, preset)).toBe(key);
            const cut = castStudy(key)!;
            expect(cut.recipe.joints).toEqual(spec.joints);
            expect(cut.recipe.shape).toEqual({ ...study.recipe.shape, high_collar: collection.id === "autumn" || spec.character === "Jun" });
            const custom = { ...preset, eyes: 2, hair: 3, coat: 3, sleeve: 2 };
            expect(fittedLook(spec.character, custom)).toBe(key);
            cut.dress(custom);
            expect(custom).toEqual({ ...preset, eyes: 2, hair: 3, coat: 3, sleeve: 2 });
            expect(fittedLook(spec.character, custom)).toBe(key);
        }
    });

    test(`${spec.character} keeps UVs, finite normals, independent trim dyes and sprite bounds at full stride`, () => {
        const style = readWardrobe({ ...defaultWardrobe, sleeve: 4, bootHeight: 4, stature: 4, legs: 4, build: 4, hips: 4 });
        const tailored = tailorFigure(study, kit, style);
        expect(avatarFaces(tailored).every(face => face.normal.every(Number.isFinite))).toBeTrue();
        for (const [i, part] of kit.entries()) {
            expect(uv2(part.detailUVs)?.length).toBe(v3(part.vertices).length);
            expect(tailored[i]!.detailUVs).toBe(part.detailUVs);
            expect(v3(tailored[i]!.normals)?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
        }
        const incomplete = { ...spec.encoded };
        delete (incomplete as Record<string, Uint8Array>)[spec.sentinel];
        expect(() => decodeLook(incomplete as typeof spec.encoded)).toThrow("Unexpected avatar motion groups");

        for (const { selection, panel } of [
            { selection: { blouseDye: 3 }, panel: "sleeves" },
            { selection: { buttons: 3 }, panel: "clasp" },
            { selection: { trim: 1 }, panel: "sprigs" },
        ] as const) {
            const pieces = tailorFigure(study, kit, readWardrobe({ ...defaultWardrobe, ...selection }));
            const changed = kit.flatMap((part, i) => v3(part.vertexColors!).some((color, j) =>
                color.some((channel, k) => channel !== vec3At(pieces[i]!.vertexColors!, j)[k]))
                ? [part.panel ?? part.binding] : []);
            expect(changed).toEqual([panel]);
        }

        for (const frame of gaitFrames) {
            const posed = poseAvatar(tailored, gaitPose("run", frame), fitJoints(spec.joints, style));
            for (const heading of headings) {
                const view = spriteView(spec.key, heading);
                const { transform, unit } = avatarRasterProjection(view, spriteHeight);
                expect(posed.every(piece => v3(piece.vertices).every(vertex => {
                    const [x, y] = transform(vertex, view.center);
                    return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
                })), `${spec.key} sprint ${frame} heading ${heading}`).toBeTrue();
            }
        }
    });
}
