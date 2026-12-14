import { expect, test } from "bun:test";
import survey from "../../../art/characters/meshes/kit-survey";
import { joints } from "../../../art/characters/kit-survey.json";
import { characters, collectionWardrobe, defaultWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { headings } from "../../client/render/scene/heading";
import { avatarFaces, avatarRasterProjection } from "../../client/render/avatar/avatar-raster";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { signatureFor } from "../../client/render/avatar/avatar-signatures";
import { castEnabled, castStudy, fittedLook } from "../../client/render/avatar/avatar-cast";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";

const id = characters.findIndex(character => character.name === "Kit");
const kit = decodeLook(survey);
const study = castStudy("kit-survey")!;

test("Field Survey preserves compatible adjustments and falls back for other garments", async () => {
    const enabled = castEnabled("Kit");
    expect((await avatarTextureUrl("kit-survey"))?.endsWith("kit-survey-detail.webp") ?? false).toBe(enabled);
    const style = readWardrobe({ ...defaultWardrobe, hair: 5, skin: 2, coat: 2, sleeve: 6, bootHeight: 4, ornament: 2 });
    expect(fittedLook("Kit", style)).toBe("kit-survey");
    expect(signatureFor(id, style)).toBe(enabled ? "kit-survey" : "kit");
    for (const edit of [{ eyes: 2 }, { hairStyle: 2 }, { headwear: 3 }, { neckwear: 2 }, { bag: 1 }]) {
        const mixed = { ...style, ...edit };
        expect(signatureFor(id, mixed)).toBe(edit.hairStyle || edit.headwear ? "kit-autumn" : "kit");
        study.dress(mixed);
        expect(mixed).toEqual(style);
    }
    expect(signatureFor(id, collectionWardrobe(styleCollections[0], id))).toBe(enabled ? "kit-chic" : "kit-autumn");
});

test("Field Survey keeps the linen sleeves, buttons and piping independently colored", () => {
    const groups = [
        { selection: { blouseDye: 3 }, panels: ["sleeves"] },
        { selection: { buttons: 3 }, panels: ["clasp", "studs"] },
        { selection: { trim: 1 }, panels: ["sprigs"] },
    ] as const;
    for (const { selection, panels } of groups) {
        const pieces = tailorFigure(study, kit, readWardrobe({ ...defaultWardrobe, ...selection }));
        const changed = kit.flatMap((part, i) => part.vertexColors!.some((color, j) =>
            color.some((channel, k) => channel !== pieces[i]!.vertexColors![j]![k]))
            ? [part.panel ?? part.binding] : []);
        expect(changed.sort()).toEqual([...panels].sort());
    }
});

test("Kit's fitted sleeves and boots keep their own paint and finite normals", () => {
    const style = readWardrobe({ ...defaultWardrobe, sleeve: 4, bootHeight: 4, stature: 4, build: 4 });
    const tailored = tailorFigure(study, kit, style);
    expect(avatarFaces(tailored).every(face => face.normal.every(Number.isFinite))).toBeTrue();
    for (const [i, part] of kit.entries()) {
        expect(part.detailUVs?.length).toBe(part.vertices.length);
        expect(part.textureWeights?.every(w => !w)).toBeTrue();
        expect(tailored[i]!.detailUVs).toBe(part.detailUVs);
        expect(tailored[i]!.normals?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
    }
    for (const binding of ["arm", "boot"] as const) {
        const index = kit.findIndex(part => part.binding === binding);
        const vertices = kit[index]!.vertices;
        expect(vertices.some(([, y], i) => Math.abs(y - tailored[index]!.vertices[i]![1]) > .04)).toBeTrue();
    }
    const { vest, ...incomplete } = survey;
    expect(() => decodeLook(incomplete)).toThrow("Unexpected avatar motion groups");
});

test("Kit stays inside the sprite frame across all headings at full stride", () => {
    const style = readWardrobe({ ...defaultWardrobe, stature: 4, legs: 4, build: 4, hips: 4 });
    const pieces = tailorFigure(study, kit, style);
    for (const frame of gaitFrames) {
        const posed = poseAvatar(pieces, gaitPose("run", frame), fitJoints(joints, style));
        for (const heading of headings) {
            const view = spriteView("kit-survey", heading);
            const { transform, unit } = avatarRasterProjection(view, spriteHeight);
            expect(posed.every(piece => piece.vertices.every(vertex => {
                const [x, y] = transform(vertex, view.center);
                return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
            })), `sprint ${frame} heading ${heading}`).toBeTrue();
        }
    }
});
