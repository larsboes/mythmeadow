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
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { signatureFor } from "../../client/render/avatar/avatar-signatures";
import { dressJun, dressRen, dressRowan, junStudyFor, renStudyFor, rowanStudyFor } from "../../client/render/avatar/avatar-study";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";

const castSpecs = [
    {
        character: "Jun", base: "jun", key: "jun-scout", flag: "jun", sentinel: "tunic",
        encoded: scout, joints: scoutRecipe.joints, studyFor: junStudyFor, dress: dressJun,
    },
    {
        character: "Ren", base: "ren", key: "ren-orchard", flag: "ren", sentinel: "jacket",
        encoded: orchard, joints: orchardRecipe.joints, studyFor: renStudyFor, dress: dressRen,
    },
    {
        character: "Rowan", base: "rowan", key: "rowan-keeper", flag: "rowan", sentinel: "overalls",
        encoded: keeper, joints: keeperRecipe.joints, studyFor: rowanStudyFor, dress: dressRowan,
    },
] as const;

for (const spec of castSpecs) {
    const id = characters.findIndex(character => character.name === spec.character);
    const kit = decodeLook(spec.encoded);

    test(`${spec.character} selects ${spec.key} only when enabled and preserves compatible dyes`, async () => {
        const enabled = [spec.flag, "cast"].includes(import.meta.env.VITE_AVATAR_STUDY ?? "");
        expect((await avatarTextureUrl(spec.key))?.endsWith(`${spec.key}-detail.png`) ?? false).toBe(enabled);
        const style = readWardrobe({ ...defaultWardrobe, hair: 5, skin: 2, coat: 2, sleeve: 6, bootHeight: 4, ornament: 2 });
        expect(spec.studyFor(style)).toBe(spec.key);
        expect(signatureFor(id, style)).toBe(enabled ? spec.key : spec.base);
        for (const edit of [{ eyes: 2 }, { hairStyle: 2 }, { headwear: 3 }, { neckwear: 2 }, { bag: 1 }]) {
            const mixed = { ...style, ...edit };
            expect(signatureFor(id, mixed)).toBe(edit.hairStyle || edit.headwear ? `${spec.base}-autumn` : spec.base);
            spec.dress(mixed);
            expect(mixed).toEqual(style);
        }
        expect(signatureFor(id, collectionWardrobe(styleCollections[0], id))).toBe(`${spec.base}-autumn`);
    });

    test(`${spec.character} keeps UVs, finite normals, independent trim dyes and sprite bounds at full stride`, () => {
        const style = readWardrobe({ ...defaultWardrobe, sleeve: 4, bootHeight: 4, stature: 4, legs: 4, build: 4, hips: 4 });
        const tailored = tailorFigure(kit, style);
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
            const pieces = tailorFigure(kit, readWardrobe({ ...defaultWardrobe, ...selection }));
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
