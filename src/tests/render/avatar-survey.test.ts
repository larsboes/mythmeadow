import { expect, test } from "bun:test";
import * as surveyModule from "../../../art/characters/meshes/kit-survey";
import { joints } from "../../../art/characters/kit-survey.json";
import { characters, collectionWardrobe, defaultWardrobe, readWardrobe, styleCollections } from "../../domain/characters";
import { decodeLook, loadLook, readLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { headings } from "../../client/render/scene/heading";
import { avatarFaces, avatarRasterProjection } from "../../client/render/avatar/avatar-raster";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { signatureFor } from "../../client/render/avatar/avatar-signatures";
import { castEnabled, castStudy, fittedLook } from "../../client/render/avatar/avatar-cast";
import { fitJoints, tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { n1, uv2, v3 } from "./mesh-tuples";
import { vec3At } from "../../client/render/mesh";

const survey = await readLook(surveyModule);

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
        const compatible = edit.eyes || edit.neckwear;
        const fallback = edit.hairStyle || edit.headwear ? "kit-autumn" : "kit";
        expect(signatureFor(id, mixed)).toBe(enabled && compatible ? "kit-survey" : fallback);
        study.dress(mixed);
        expect(mixed).toEqual(compatible ? { ...style, ...edit } : style);
    }
    expect(signatureFor(id, collectionWardrobe(styleCollections[0], id))).toBe(enabled ? "kit-chic" : "kit-autumn");
});

test("Kit’s dyed curls reach the belt, upper back or collar without coloring the Evening pins", async () => {
    const lengths = [
        ["kit-chic", joints.hip, joints.elbow],
        ["kit-survey", joints.elbow, joints.shoulder],
        ["kit-evening", joints.shoulder, study.scalp],
    ] as const;
    for (const [name, low, high] of lengths) {
        const parts = await loadLook(await castStudy(name)!.load());
        const body = parts.find(part => part.binding === "body" && !part.panel)!;
        const fall = parts.find(part => part.panel === "tresses");
        const hair = fall ?? body;
        const curls = v3(hair.vertices).filter((_, i) => vec3At(hair.paintMasks!, i)[1]);
        const tip = Math.min(...curls.map(([, y]) => y));
        expect(tip, name).toBeGreaterThan(low);
        expect(tip, name).toBeLessThan(high);
        if (name !== "kit-evening") {
            expect(fall?.binding).toBe("waves");
            const tipIndex = v3(hair.vertices).findIndex(([, y]) => y === tip);
            const root = v3(hair.vertices).findIndex(([, y]) => y > joints.shoulder + .14);
            expect(root).toBeGreaterThanOrEqual(0);
            for (const gait of ["walk", "run"] as const) {
                const depths = gaitFrames.map(frame => {
                    const moved = poseAvatar([hair], gaitPose(gait, frame), joints)[0]!;
                    expect(vec3At(moved.vertices, root)).toEqual(vec3At(hair.vertices, root));
                    expect(moved.textureVertices).toBe(hair.vertices);
                    return vec3At(moved.vertices, tipIndex)[2];
                });
                expect(Math.max(...depths) - Math.min(...depths), name).toBeGreaterThan(.005);
            }
            continue;
        }
        expect(fall).toBeUndefined();
        const pins = parts.find(part => part.panel === "pins")!;
        expect(v3(pins.paintMasks!).every(([, hair]) => !hair)).toBeTrue();
        expect(v3(pins.vertices).some(([x, y, z]) => curls.some(([u, v, w]) =>
            Math.hypot(u - x, v - y, w - z) < .012))).toBeTrue();
    }
});

test("Kit’s compass stays undyed and each loose front curl rests near its lapel", async () => {
    for (const name of ["kit-survey", "kit-chic", "kit-evening"] as const) {
        const parts = await loadLook(await castStudy(name)!.load());
        const body = parts.find(part => part.binding === "body" && !part.panel)!;
        const dial = v3(body.paintMasks!).filter((_, i) => {
            const [x, y, z] = vec3At(body.vertices, i);
            return Math.hypot(x - .097, y - 2.488) < .029 && z > .153;
        });
        expect(dial.length, name).toBeGreaterThan(0);
        expect(dial.every(mask => mask.every(value => !value)), name).toBeTrue();
        if (name === "kit-evening") continue;

        const hair = parts.find(part => part.panel === "tresses")!;
        const shell = parts.find(part => part.panel === "vest" || part.panel === "trench")!;
        for (const side of [-1, 1]) {
            const lapel = v3(shell.vertices).filter(([x, y, z]) => side * x > 0 && z > .065 && y > 2.35 && y < 2.57);
            const near = v3(hair.vertices).some(([x, y, z]) => side * x > 0 && z > .107 && y > 2.39 && y < 2.53 &&
                lapel.some(([u, v, w]) => Math.hypot(x - u, y - v, z - w) < .020));
            expect(near, name).toBeTrue();
        }
    }
});

test("Field Survey switches the crown with the cap, not the curls or clothes", async () => {
    const style = { ...defaultWardrobe };
    for (const headwear of [0, 1]) {
        style.headwear = headwear;
        expect(fittedLook("Kit", style)).toBe("kit-survey");
        const panels = kit.filter(part => !part.wear || part.wear(style)).map(part => part.panel);
        expect(panels).toContain("tresses");
        expect(panels.includes("hat")).toBe(!headwear);
        expect(panels.includes("ringlets")).toBe(!!headwear);
    }
    const evening = castStudy("kit-evening")!;
    expect(fittedLook("Kit", collectionWardrobe(styleCollections[3], id))).toBe(evening.key);
    const original = await loadLook(await evening.load());
    for (const binding of ["leg", "boot"] as const) {
        expect(kit.find(part => part.binding === binding)!.vertices)
            .toEqual(original.find(part => part.binding === binding)!.vertices);
    }
});

test("Kit’s slim trousers stay inside the map case at every stride", () => {
    const bag = kit.find(part => part.panel === "case")!;
    const leg = kit.find(part => part.binding === "leg")!;
    const hem = Math.min(...v3(bag.vertices).map(([, y]) => y));
    expect(Math.max(...v3(leg.vertices).map(([x]) => Math.abs(x)))).toBeLessThan(.30);
    for (const gait of ["walk", "run"] as const) for (const frame of gaitFrames) {
        const pose = gaitPose(gait, frame);
        const moved = poseAvatar([leg], pose, joints)[0]!;
        expect(v3(moved.vertices).some(([x, y]) => x > .30 && y >= hem), pose).toBeFalse();
    }
});

test("Field Survey keeps the linen sleeves, buttons and piping independently colored", () => {
    const groups = [
        { selection: { blouseDye: 3 }, panels: ["sleeves"] },
        { selection: { buttons: 3 }, panels: ["clasp", "studs"] },
        { selection: { trim: 1 }, panels: ["sprigs"] },
    ] as const;
    for (const { selection, panels } of groups) {
        const pieces = tailorFigure(study, kit, readWardrobe({ ...defaultWardrobe, ...selection }));
        const changed = kit.flatMap((part, i) => v3(part.vertexColors!).some((color, j) =>
            color.some((channel, k) => channel !== vec3At(pieces[i]!.vertexColors!, j)[k]))
            ? [part.panel ?? part.binding] : []);
        expect(changed.sort()).toEqual([...panels].sort());
    }
});

test("Kit’s fitted sleeves and boots keep their own paint and finite normals", async () => {
    const style = readWardrobe({ ...defaultWardrobe, sleeve: 4, bootHeight: 4, stature: 4, build: 4 });
    const tailored = tailorFigure(study, kit, style);
    expect(avatarFaces(tailored).every(face => face.normal.every(Number.isFinite))).toBeTrue();
    for (const [i, part] of kit.entries()) {
        expect(uv2(part.detailUVs)?.length).toBe(v3(part.vertices).length);
        expect(n1(part.textureWeights)?.every(w => !w)).toBeTrue();
        expect(tailored[i]!.detailUVs).toBe(part.detailUVs);
        expect(v3(tailored[i]!.normals)?.every(n => Math.abs(Math.hypot(...n) - 1) < .001)).toBeTrue();
    }
    const arm = kit.findIndex(part => part.binding === "arm");
    expect(v3(kit[arm]!.vertices).some(([, y], i) => Math.abs(y - vec3At(tailored[arm]!.vertices, i)[1]) > .04)).toBeTrue();
    const chic = castStudy("kit-chic")!;
    const coat = await loadLook(await chic.load());
    const boots = coat.findIndex(part => part.binding === "boot");
    const adjusted = tailorFigure(chic, coat, style);
    expect(v3(coat[boots]!.vertices).some(([, y], i) => Math.abs(y - vec3At(adjusted[boots]!.vertices, i)[1]) > .04)).toBeTrue();
    const low = kit.findIndex(part => part.binding === "boot");
    expect(v3(tailorFigure(study, kit, { ...defaultWardrobe, bootHeight: 4 })[low]!.vertices)).toEqual(v3(kit[low]!.vertices));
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
            expect(posed.every(piece => v3(piece.vertices).every(vertex => {
                const [x, y] = transform(vertex, view.center);
                return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
            })), `sprint ${frame} heading ${heading}`).toBeTrue();
        }
    }
});
