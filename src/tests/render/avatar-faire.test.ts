import { expect, test } from "bun:test";
import * as faireModule from "../../../art/characters/parts/looks/mei-faire";
import { joints } from "../../../art/characters/mei-faire.json";
import { characters, collectionWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { readLook } from "../../client/render/avatar/avatar-look-loader";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { headings } from "../../client/render/avatar/heading";
import { createTestRasterContext } from "./raster-fixture";
import { avatarFaces, avatarRasterProjection, paintFaces } from "../../client/render/avatar/avatar-raster";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { signatureFor } from "../../client/render/avatar/avatar-signatures";
import { dressMei } from "../../client/render/avatar/avatar-study";
import { castStudy, fittedLook, offeredLook, signatureWardrobe } from "../../client/render/avatar/avatar-cast";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { uv2, v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const faire = await readLook(faireModule);

const id = characters.findIndex(character => character.name === "Mei");
const personal = collectionWardrobe(styleCollections[3], id);
const kit = decodeLook(faire);
const study = castStudy("mei-faire")!;

test("Seed Faire preserves compatible adjustments and leaves the look for other garments", async () => {
    expect((await avatarTextureUrl("mei-faire"))?.endsWith("mei-faire-detail.webp")).toBeTrue();
    const signature = signatureFor(id, signatureWardrobe(id));
    const style = { ...personal, hair: 5, skin: 2, earrings: 1, hem: 4, sleeve: 6, ornament: 2 };
    expect(fittedLook("Mei", style)).toBe("mei-faire");
    expect(signatureFor(id, style)).toBe("mei-faire");
    for (const edit of [{ eyes: 2 }, { hairStyle: 2 }, { headwear: 3 }, { neckwear: 2 }, { bag: 1 }]) {
        const mixed = { ...style, ...edit };
        const compatible = edit.eyes || edit.neckwear;
        expect(offeredLook("Mei", mixed)).toBe(compatible ? "mei-faire" : undefined);
        expect(signatureFor(id, mixed)).toBe(compatible ? "mei-faire" : signature);
        dressMei(mixed);
        expect(mixed).toEqual(style);
    }
    expect(signatureFor(id, collectionWardrobe(styleCollections[0], id))).toBe("mei-chic");
});

test("the cardigan leaves a clear opening for the linen bib at both fit limits", () => {
    const { ctx, readOutput } = createTestRasterContext(320, 320);
    const view = { yaw: 0, tilt: 0, zoom: 5, center: 2.48 };
    const knit = kit.findIndex(piece => piece.panel === "blouse");
    const linen = kit.findIndex(piece => piece.binding === "body" && !piece.panel);
    for (const fit of [0, 4, 8]) {
        const parts = tailorFigure(study, kit, { ...personal, ease: fit, build: fit, waist: fit, shoulders: fit });
        function covered(index: number) {
            paintFaces(ctx, avatarFaces([parts[index]!]), view);
            const { data, width } = readOutput()!;
            // The center strip below the bow stays inside the V even at the narrowest fit.
            let count = 0;
            for (let y = 110; y < 227; y++) {
                for (let x = 141; x < 179; x++) {
                    if (data[4 * (y * width + x) + 3]) count++;
                }
            }
            return count;
        }
        expect(covered(knit)).toBe(0);
        expect(covered(linen)).toBe((227 - 110) * (179 - 141));
    }
});

test("Seed Faire keeps the linen, knit, buttons and embroidery independently colored", () => {
    const groups = [
        { selection: { blouseDye: 3 }, panels: ["blouse", "sleeves"] },
        { selection: { buttons: 3 }, panels: ["clasp", "studs"] },
        { selection: { trim: 1 }, panels: ["sprigs", "stitches"] },
    ] as const;
    for (const { selection, panels } of groups) {
        const pieces = tailorFigure(study, kit, { ...personal, ...selection });
        const changed = kit.flatMap((part, i) => v3(part.vertexColors!).some((color, j) =>
            color.some((channel, k) => channel !== vec3At(pieces[i]!.vertexColors!, j)[k]))
            ? [part.panel ?? part.binding] : []);
        expect(changed.sort()).toEqual([...panels].sort());
    }
});

test("Mei's fitted sleeves, hair and pleats keep their own paint and finite normals", () => {
    const style = readWardrobe({ ...personal, hairLength: 4, volume: 4, sleeve: 4, hem: 4, flare: 8, pleats: 4 });
    const tailored = tailorFigure(study, kit, style);
    expect(avatarFaces(tailored).every(face => face.normal.every(Number.isFinite))).toBeTrue();
    for (const [i, part] of kit.entries()) {
        expect(uv2(part.detailUVs)?.length).toBe(v3(part.vertices).length);
        expect(tailored[i]!.detailUVs).toBe(part.detailUVs);
        expect(v3(tailored[i]!.normals)?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
    }
    for (const binding of ["skirt", "waves", "arm"] as const) {
        const index = kit.findIndex(part => part.binding === binding);
        const vertices = v3(kit[index]!.vertices);
        expect(vertices.some(([, y], i) => Math.abs(y - vec3At(tailored[index]!.vertices, i)[1]) > .04)).toBeTrue();
    }
    const { tresses, ...incomplete } = faire;
    expect(() => decodeLook(incomplete)).toThrow("Unexpected avatar motion groups");
});

test("the long hem stays in the sprite at full stride and hangs straight in a dressing pose", () => {
    const skirt = kit.find(mesh => mesh.binding === "skirt")!;
    const hem = v3(skirt.vertices).filter(([, y]) => y < .75);
    for (const pose of ["poised", "heroic"] as const) {
        const posed = poseAvatar([skirt], pose, joints)[0]!;
        const depth = Math.max(...v3(posed.vertices).map(v => Math.abs(v[2])));
        expect(depth).toBeLessThan(Math.max(...hem.map(v => Math.abs(v[2]))) + .02);
    }
    const style = { ...personal, stature: 4, legs: 4, flare: 4, hem: 4, build: 4, hips: 4 };
    const pieces = tailorFigure(study, kit, style);
    for (const frame of gaitFrames) {
        const posed = poseAvatar(pieces, gaitPose("run", frame), fitJoints(joints, style));
        for (const heading of headings) {
            const view = spriteView("mei-faire", heading);
            const { transform, unit } = avatarRasterProjection(view, spriteHeight);
            expect(posed.every(piece => v3(piece.vertices).every(vertex => {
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
        const rest = v3(kit[index]!.vertices);
        const posed = v3(sprint[index]!.vertices);
        const fixed = rest.filter(([, y]) => y >= anchor);
        expect(fixed.length).toBeGreaterThan(0);
        expect(posed.filter(([, y]) => y >= anchor)).toEqual(fixed);
        expect(posed.some(([, y, z], i) => y < anchor && Math.abs(z - rest[i]![2]) > .025)).toBeTrue();
    }
});
