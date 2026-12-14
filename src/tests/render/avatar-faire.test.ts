import { expect, test } from "bun:test";
import faire from "../../../art/characters/meshes/mei-faire";
import { joints } from "../../../art/characters/mei-faire.json";
import { characters, collectionWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { headings } from "../../client/render/scene/heading";
import { avatarFaces, avatarRasterProjection } from "../../client/render/avatar/avatar-raster";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { signatureFor } from "../../client/render/avatar/avatar-signatures";
import { dressMei, meiStudyFor } from "../../client/render/avatar/avatar-study";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";

const id = characters.findIndex(character => character.name === "Mei");
const personal = collectionWardrobe(styleCollections[3], id);
const kit = decodeLook(faire);

test("only Seed Faire uses the optional Mei figure, including fitted and dyed looks", async () => {
    const enabled = import.meta.env.VITE_AVATAR_STUDY === "mei";
    expect((await avatarTextureUrl("mei-faire"))?.endsWith("mei-faire-detail.png") ?? false).toBe(enabled);
    const style = { ...personal, hair: 5, skin: 2, earrings: 1, hem: 4, sleeve: 6, ornament: 2 };
    expect(meiStudyFor(style)).toBe("mei-faire");
    expect(signatureFor(id, style)).toBe(enabled ? "mei-faire" : "mei-personal");
    for (const edit of [{ eyes: 2 }, { hairStyle: 2 }, { headwear: 3 }, { neckwear: 2 }, { bag: 1 }]) {
        const mixed = { ...style, ...edit };
        expect(signatureFor(id, mixed)).toBe("mei-personal");
        dressMei(mixed);
        expect(mixed).toEqual(style);
    }
    expect(signatureFor(id, collectionWardrobe(styleCollections[0], id))).toBe("mei-autumn");
});

test("Mei's fitted sleeves, hair and pleats keep their own paint and finite normals", () => {
    const style = readWardrobe({ ...personal, hairLength: 4, volume: 4, sleeve: 4, hem: 4, flare: 8, pleats: 4 });
    const tailored = tailorFigure(kit, style);
    expect(avatarFaces(tailored).every(face => face.normal.every(Number.isFinite))).toBeTrue();
    for (const [i, part] of kit.entries()) {
        expect(part.detailUVs?.length).toBe(part.vertices.length);
        expect(part.textureWeights?.every(w => !w)).toBeTrue();
        expect(tailored[i]!.detailUVs).toBe(part.detailUVs);
        expect(tailored[i]!.normals?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
    }
    for (const binding of ["skirt", "waves", "arm"] as const) {
        const index = kit.findIndex(part => part.binding === binding);
        const vertices = kit[index]!.vertices;
        expect(vertices.some(([, y], i) => Math.abs(y - tailored[index]!.vertices[i]![1]) > .04)).toBeTrue();
    }
    const { tresses, ...incomplete } = faire;
    expect(() => decodeLook(incomplete)).toThrow("Unexpected avatar motion groups");
});

test("the long hem stays in the sprite at full stride and hangs straight in a dressing pose", () => {
    const skirt = kit.find(mesh => mesh.binding === "skirt")!;
    const hem = skirt.vertices.filter(([, y]) => y < .75);
    for (const pose of ["poised", "heroic"] as const) {
        const posed = poseAvatar([skirt], pose, joints)[0]!;
        const depth = Math.max(...posed.vertices.map(v => Math.abs(v[2])));
        expect(depth).toBeLessThan(Math.max(...hem.map(v => Math.abs(v[2]))) + .02);
    }
    const style = { ...personal, stature: 4, legs: 4, flare: 4, hem: 4, build: 4, hips: 4 };
    const pieces = tailorFigure(kit, style);
    for (const frame of gaitFrames) {
        const posed = poseAvatar(pieces, gaitPose("run", frame), fitJoints(joints, style));
        for (const heading of headings) {
            const view = spriteView("mei-faire", heading);
            const { transform, unit } = avatarRasterProjection(view, spriteHeight);
            expect(posed.every(piece => piece.vertices.every(vertex => {
                const [x, y] = transform(vertex, view.center);
                return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
            })), `sprint ${frame} heading ${heading}`).toBeTrue();
        }
    }
});

test("Mei's roots and waistband stay put while her hair and hem move independently", () => {
    const sprint = poseAvatar(kit, "run-1", joints);
    for (const binding of ["skirt", "waves"] as const) {
        const index = kit.findIndex(piece => piece.binding === binding);
        const anchor = binding === "skirt" ? joints.hip + .16 : joints.shoulder + .14;
        const rest = kit[index]!.vertices;
        const posed = sprint[index]!.vertices;
        const fixed = rest.filter(([, y]) => y >= anchor);
        expect(fixed.length).toBeGreaterThan(0);
        expect(posed.filter(([, y]) => y >= anchor)).toEqual(fixed);
        expect(posed.some(([, y, z], i) => y < anchor && Math.abs(z - rest[i]![2]) > .025)).toBeTrue();
    }
});
