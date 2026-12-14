import { expect, test } from "bun:test";
import scout from "../../../art/characters/meshes/jun-scout";
import scoutRecipe from "../../../art/characters/jun-scout.json";
import orchard from "../../../art/characters/meshes/ren-orchard";
import orchardRecipe from "../../../art/characters/ren-orchard.json";
import keeper from "../../../art/characters/meshes/rowan-keeper";
import keeperRecipe from "../../../art/characters/rowan-keeper.json";
import { characters, collectionWardrobe, defaultWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { headings } from "../../client/render/scene/heading";
import { avatarFaces, avatarRasterProjection } from "../../client/render/avatar/avatar-raster";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { bindings, poseAvatar } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, signatureFor, signatureParts } from "../../client/render/avatar/avatar-signatures";
import { cast, castEnabled, castStudy, fittedLook } from "../../client/render/avatar/avatar-cast";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";

test("each cast row lists the optional panels in its own export", async () => {
    const core = new Set<string>([...bindings, "skirt"]);
    for (const { key, load, pieces } of cast) {
        const { default: encoded } = await load();
        const panels = Object.keys(encoded).filter(name => !core.has(name));
        expect(panels.sort(), key).toEqual(Object.keys(pieces).sort());
    }
});

test("the Chic hem follows each rising knee while the belt and fasteners stay with the torso", async () => {
    const coats = cast.filter(study => "trench" in study.pieces);
    expect(coats.length).toBeGreaterThan(0);
    for (const { key, load, recipe } of coats) {
        const parts = decodeLook((await load()).default);
        const shell = parts.find(part => part.panel === "trench")!;
        const clasp = parts.find(part => part.panel === "clasp")!;
        expect([shell.binding, clasp.binding], key).toEqual(["coat", "coat"]);
        const hem = Math.min(...shell.vertices.map(v => v[1]));
        for (const gait of ["walk", "run"] as const) {
            for (const [frame, side] of [[2, 1], [6, -1]] as const) {
                const pose = gaitPose(gait, frame);
                const [raised, torso, hardware, fixed] = poseAvatar([
                    shell, { ...shell, binding: "body" }, clasp, { ...clasp, binding: "body" },
                ], pose, recipe.joints);
                const lift = (leg: number) => Math.max(...shell.vertices.map(([x, y, z], i) =>
                    y < hem + .04 && x * leg > .1 && z > 0 ? raised!.vertices[i]![1] - y : 0));
                expect(lift(side), key + pose).toBeGreaterThan(.03);
                expect(lift(side), key + pose).toBeGreaterThan(lift(-side));
                for (const [rest, moving, rigid] of [[shell, raised!, torso!], [clasp, hardware!, fixed!]] as const) {
                    const attached = rest.vertices.every(([, y], i) => y < recipe.joints.hip + .2 ||
                        moving.vertices[i]!.every((value, axis) => value === rigid.vertices[i]![axis]));
                    expect(attached, key + pose).toBeTrue();
                }
            }
        }
    }
});

test("replacing pins with a clip keeps the selected garment’s sleeve fit and dye", async () => {
    for (const { key, character, dress, pieces } of cast) {
        if (!castEnabled(character) || !("pins" in pieces) || !("sleeves" in pieces)) continue;
        const index = characters.findIndex(row => row.name === character);
        await loadSignatureMesh(key);
        const sleeve = (ornament: number) => {
            const style = { ...defaultWardrobe, ornament, sleeve: 4, blouseDye: 3 };
            dress(style);
            const parts = signatureParts(key, style);
            expect(parts.some(part => part.panel === "pins")).toBe(!ornament);
            return avatarModel(index, style)[parts.findIndex(part => part.panel === "sleeves")]!;
        };
        const pinned = sleeve(0), clipped = sleeve(1);
        expect(clipped.vertices, key).toEqual(pinned.vertices);
        expect(clipped.vertexColors, key).toEqual(pinned.vertexColors);
    }
});

const castSpecs = [
    {
        character: "Jun", base: "jun", key: "jun-scout", flag: "jun", sentinel: "tunic",
        encoded: scout, joints: scoutRecipe.joints,
    },
    {
        character: "Ren", base: "ren", key: "ren-orchard", flag: "ren", sentinel: "jacket",
        encoded: orchard, joints: orchardRecipe.joints,
    },
    {
        character: "Rowan", base: "rowan", key: "rowan-keeper", flag: "rowan", sentinel: "overalls",
        encoded: keeper, joints: keeperRecipe.joints,
    },
] as const;

for (const spec of castSpecs) {
    const id = characters.findIndex(character => character.name === spec.character);
    const kit = decodeLook(spec.encoded);
    const study = castStudy(spec.key)!;

    test(`${spec.character} selects ${spec.key} only when enabled and preserves compatible dyes`, async () => {
        const enabled = castEnabled(spec.character);
        expect((await avatarTextureUrl(spec.key))?.endsWith(`${spec.key}-detail.webp`) ?? false).toBe(enabled);
        const style = readWardrobe({ ...defaultWardrobe, hair: 5, skin: 2, coat: 2, sleeve: 6, bootHeight: 4, ornament: 2 });
        expect(fittedLook(spec.character, style)).toBe(spec.key);
        expect(signatureFor(id, style)).toBe(enabled ? spec.key : spec.base);
        for (const edit of [{ eyes: 2 }, { hairStyle: 2 }, { headwear: 3 }, { neckwear: 2 }, { bag: 1 }]) {
            const mixed = { ...style, ...edit };
            expect(signatureFor(id, mixed)).toBe(edit.hairStyle || edit.headwear ? `${spec.base}-autumn` : spec.base);
            study.dress(mixed);
            expect(mixed).toEqual(style);
        }
        expect(signatureFor(id, collectionWardrobe(styleCollections[0], id))).toBe(`${spec.base}-autumn`);
    });

    test(`${spec.character} keeps UVs, finite normals, independent trim dyes and sprite bounds at full stride`, () => {
        const style = readWardrobe({ ...defaultWardrobe, sleeve: 4, bootHeight: 4, stature: 4, legs: 4, build: 4, hips: 4 });
        const tailored = tailorFigure(study, kit, style);
        expect(avatarFaces(tailored).every(face => face.normal.every(Number.isFinite))).toBeTrue();
        for (const [i, part] of kit.entries()) {
            expect(part.detailUVs?.length).toBe(part.vertices.length);
            expect(part.textureWeights?.every(w => !w)).toBeTrue();
            expect(tailored[i]!.detailUVs).toBe(part.detailUVs);
            expect(tailored[i]!.normals?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
        }
        const incomplete = { ...spec.encoded };
        delete (incomplete as Record<string, string>)[spec.sentinel];
        expect(() => decodeLook(incomplete as typeof spec.encoded)).toThrow("Unexpected avatar motion groups");

        for (const { selection, panel } of [
            { selection: { blouseDye: 3 }, panel: "sleeves" },
            { selection: { buttons: 3 }, panel: "clasp" },
            { selection: { trim: 1 }, panel: "sprigs" },
        ] as const) {
            const pieces = tailorFigure(study, kit, readWardrobe({ ...defaultWardrobe, ...selection }));
            const changed = kit.flatMap((part, i) => part.vertexColors!.some((color, j) =>
                color.some((channel, k) => channel !== pieces[i]!.vertexColors![j]![k]))
                ? [part.panel ?? part.binding] : []);
            expect(changed).toEqual([panel]);
        }

        for (const frame of gaitFrames) {
            const posed = poseAvatar(tailored, gaitPose("run", frame), fitJoints(spec.joints, style));
            for (const heading of headings) {
                const view = spriteView(spec.key, heading);
                const { transform, unit } = avatarRasterProjection(view, spriteHeight);
                expect(posed.every(piece => piece.vertices.every(vertex => {
                    const [x, y] = transform(vertex, view.center);
                    return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
                })), `${spec.key} sprint ${frame} heading ${heading}`).toBeTrue();
            }
        }
    });
}
