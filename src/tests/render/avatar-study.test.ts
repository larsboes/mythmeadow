import { expect, test } from "bun:test";
import { castEnabled, castStudy } from "../../client/render/avatar/avatar-cast";
import * as encodedModule from "../../../art/characters/meshes/mira-study";
import * as summerModule from "../../../art/characters/meshes/mira-promenade";
import { portrait, shape } from "../../../art/characters/mira-study.json";
import { defaultWardrobe, characters, readWardrobe } from "../../domain/characters";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { headings } from "../../client/render/scene/heading";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { decodeLook, decodeMesh, readLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarVertexStride, packAvatarVertices } from "../../client/render/avatar/avatar-vertex-buffer";
import { avatarProjectionUrl, avatarTextureUrl } from "../../client/render/avatar/avatar-projection";
import { avatarFaces, avatarRasterProjection, paintFaces } from "../../client/render/avatar/avatar-raster";
import { poseAvatar, type RigMesh } from "../../client/render/avatar/avatar-rig";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { tailorFigure } from "../../client/render/avatar/avatar-tailoring";
import { limit, steps } from "../../domain/tailoring";
import { headPoint, studyJewelry } from "../../client/render/avatar/avatar-study";
import { loadSignatureMesh, rigJoints, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { packVec3s, vec3At, type Vec3 } from "../../client/render/mesh";
import { createTestRasterContext } from "./raster-fixture";
import { n1, uv2, v3 } from "./mesh-tuples";

const encoded = await readLook(encodedModule);
const summer = await readLook(summerModule);

const study = "mira-study";
const mira = characters.findIndex(({ name }) => name === "Mira");
const parts = decodeLook(encoded);
const joints = rigJoints(study);
const summerKit = decodeLook(summer);
const summerStyle = readWardrobe({ top: 6, hairStyle: 2, headwear: 2, bag: 1 });
const max = steps.indexOf(limit);
const tallest = { ...summerStyle, stature: max, legs: max, bootHeight: max, hairLength: max, flare: max, hips: max };

// Portrait samples are rest-pose points, projected through the recipe's portrait view. Head points were measured
// on a head of REFERENCE_HEAD_SCALE and follow the recipe's head. The chin shadow sits on the neck: its height
// follows the jaw, its width stays with the neck. The pendant stays with the body.
const portraitSize = 384;
function portraitPixel([x, y]: readonly number[]): [number, number] {
    const unit = portraitSize * portrait.zoom * .5;
    return [Math.round(portraitSize / 2 + x! * unit), Math.round(portraitSize / 2 - (y! - portrait.center) * unit)];
}
const onHead = (x: number, y: number) => portraitPixel(headPoint([x, y, 0], shape.head_scale));
const onNeck = (x: number, y: number) => portraitPixel([x, headPoint([0, y, 0], shape.head_scale)[1]]);
const onBody = (x: number, y: number) => portraitPixel([x, y]);
const outfits = [
    { name: study, model: parts },
    { name: "mira-promenade", model: summerKit.filter(part => !part.wear || part.wear(summerStyle)) },
] as const;

test("only the study build selects generated Mira, and only with fitted wardrobe choices", async () => {
    const expected = castEnabled("Mira") ? study : "mira";
    expect((await avatarTextureUrl(study))?.endsWith("/mira-study-detail.webp") ?? false).toBe(expected === study);
    expect(signatureFor(mira, defaultWardrobe)).toBe(expected);
    expect(signatureFor(mira, readWardrobe({ coat: 1, hair: 2, skin: 1 }))).toBe(expected);
    for (const choice of [{ earrings: 1 }, { neckwear: 2 }, { earrings: 2, neckwear: 3, skin: 1 },
        { accessory: 1 }, { accessory: 2 }, { accessory: 8 }, { accessory: 9 }]) {
        expect(signatureFor(mira, readWardrobe(choice))).toBe(expected);
    }
    expect(signatureFor(mira, readWardrobe({ neckwear: 1, earrings: 2 }))).toBe("mira");
    expect(signatureFor(mira, readWardrobe({ accessory: 7 }))).toBe("mira");
    expect(signatureFor(mira, readWardrobe({ footwear: 1 }))).toBe("mira");
    expect(signatureFor(mira, readWardrobe({ headwear: 1 }))).toBe("mira-autumn");
    expect(signatureFor(mira, readWardrobe({ eyes: 2 }))).toBe(expected);
});

test("the fitted earrings and necklaces can be worn separately or together", () => {
    const jewelry = (earrings = 0, neckwear = 0) => studyJewelry(readWardrobe({ earrings, neckwear }));
    expect(jewelry()).toHaveLength(0);
    for (const [earrings, neckwear] of [[1, 2], [2, 3]] as const) {
        const ears = jewelry(earrings), neck = jewelry(0, neckwear);
        expect(ears.length).toBeGreaterThan(0);
        expect(neck.length).toBeGreaterThan(0);
        expect(ears.every(piece => v3(piece.vertices).every(([, y]) => y > 2.8))).toBe(true);
        expect(neck.every(piece => v3(piece.vertices).every(([, y]) => y < 2.7))).toBe(true);
        const chain = neck.flatMap(piece => piece.vertices);
        expect(chain.some(([, , z]) => z < -.070)).toBeTrue();
        expect(Math.max(...chain.filter(([, y]) => y > 2.677).map(([x]) => Math.abs(x)))).toBeLessThan(.064);
        const both = jewelry(earrings, neckwear);
        expect(both).toEqual([...ears, ...neck]);
        expect(both.every(piece => piece.binding === "body" && !piece.paintMasks)).toBe(true);
    }
    expect(studyJewelry(readWardrobe({ accessory: 8, earrings: 1 }))).toEqual(jewelry(1));
    expect(studyJewelry(readWardrobe({ accessory: 2 }))).toEqual(jewelry(0, 2));
    expect(studyJewelry(readWardrobe({ accessory: 9 }))).toEqual(jewelry(0, 3));
});

test("Mira has no baked-in gold jewelry and her wardrobe adds it without replacing the fitted rig", async () => {
    const size = portraitSize;
    const { ctx, readOutput } = createTestRasterContext(size, size);
    function gold(model: RigMesh[]) {
        paintFaces(ctx, avatarFaces(model), { ...portrait, yaw: 0, tilt: 0 });
        const { data } = readOutput()!;
        // The small regions around each ear and the pendant exclude the eyes and shirt badge.
        return [onHead(-.114, 2.8445), onHead(.114, 2.8445), onBody(0, 2.6362)].map(([cx, cy]) => {
            for (let y = cy - 7; y <= cy + 7; y++) {
                for (let x = cx - 8; x <= cx + 8; x++) {
                    const i = (y * size + x) * 4;
                    // Gold has much less blue than the cream undershirt just below the pendant.
                    if (data[i] > 178 && data[i + 1] > 146 && data[i + 2] < 130) return true;
                }
            }
            return false;
        });
    }
    expect(gold(parts)).toEqual([false, false, false]);
    const enabled = castEnabled("Mira");
    if (enabled) await loadSignatureMesh(study);
    for (const [earrings, neckwear] of [[1, 0], [0, 2], [1, 2]]) {
        const style = readWardrobe({ earrings, neckwear });
        const model = enabled ? avatarModel(mira, style) : [...parts, ...studyJewelry(style, shape.head_scale)];
        expect(model.slice(0, parts.length).map(piece => piece.binding)).toEqual(parts.map(piece => piece.binding));
        expect(gold(model)).toEqual([!!earrings, !!earrings, !!neckwear]);
    }
});

test("both Creek Guide boots use the same leather before local seam shadows", () => {
    const boot = parts.find(part => part.binding === "boot")!;
    // Average each section independently so contrasting hardware cannot mask a darker upper.
    for (const [low, high] of [[.06, .20], [.32, .51], [.61, .69]] as const) {
        const mean = (side: number) => {
            const colors = v3(boot.vertices).flatMap(([x, y], i) =>
                side * x > 0 && y > low && y < high ? [vec3At(boot.vertexColors!, i)] : []);
            expect(colors.length).toBeGreaterThan(0);
            return colors.reduce((sum, [r, g, b]) => sum + (r + 2*g + b) / 4, 0) / colors.length;
        };
        expect(Math.abs(mean(1) - mean(-1))).toBeLessThan(.02);
    }
});

test("Mira uses surface paint, never the hand in the side projection", () => {
    expect(avatarProjectionUrl(study)).toBeUndefined();
    expect(parts.map(part => part.binding)).toEqual(["body", "arm", "leg", "boot"]);
    for (const part of parts) {
        expect(uv2(part.detailUVs)?.length).toBe(v3(part.vertices).length);
        expect(uv2(part.detailUVs)?.every(([u, v]) => u > 0 && u < 1 && v > 0 && v < 1)).toBe(true);
        expect(n1(part.textureWeights)?.length).toBe(v3(part.vertices).length);
        expect(n1(part.textureWeights)?.every(weight => weight === 0)).toBe(true);
        expect(v3(part.vertexColors)?.every(color => color.every(c => c >= 0 && c <= 1))).toBe(true);
        expect(avatarFaces([part]).every(face => face.normal.every(Number.isFinite))).toBe(true);
    }
    const channels = parts.flatMap(part => v3(part.paintMasks!));
    for (const channel of [0, 1, 2]) expect(channels.some(mask => mask[channel] === 1)).toBe(true);
    expect(channels.every(([r, g, b]) => r + g + b <= 1)).toBe(true);
});

test.each(outfits)("$name shows both eyes in three-quarter views and only the near eye in profile", ({ model }) => {
    const size = 384;
    const { ctx, readOutput } = createTestRasterContext(size, size);
    const faces = avatarFaces(model);
    for (const turn of [-2, -1, 0, 1, 2]) {
        paintFaces(ctx, faces, { ...portrait, yaw: turn * Math.PI / 4, tilt: 0 });
        const { data } = readOutput()!;
        // In the eye band only the whites and catchlights are this bright. Bridge the dark
        // pupil within each eye, but not the gap across the nose. Keep the hair in the render.
        const top = Math.floor(size * .4), bottom = size * .5;
        const bright = (x: number, y: number) => {
            const pixel = (y * size + x) * 4;
            return data[pixel]! > 188 && data[pixel + 1]! > 165 && data[pixel + 2]! > 130;
        };
        const spans: { columns: number; left: number; right: number }[] = [];
        let last = -size;
        for (let x = 0; x < size; x++) {
            for (let y = top; y < bottom; y++) {
                if (!bright(x, y)) continue;
                if (x - last > 12) spans.push({ columns: 0, left: x, right: x });
                const span = spans[spans.length - 1]!;
                span.columns++;
                span.right = x;
                last = x;
                break;
            }
        }
        expect(spans, `visible eyes at ${turn * 45} degrees`).toHaveLength(Math.abs(turn) === 2 ? 1 : 2);
        expect(spans.every(({ columns }) => columns >= 5)).toBe(true);
        if (turn !== 0) continue;
        // A visible eye can still look cross-eyed. In the front view the pupil should
        // sit between the two whites, with a bright catchlight above it.
        for (const { left, right } of spans) {
            const middle = Math.round((left + right) / 2);
            const radius = Math.floor((right - left) / 6);
            let glint = false, pupil = false;
            for (let y = top; y < bottom; y++) {
                if (glint && bright(left + 2, y) && bright(right - 2, y) &&
                    data[(y * size + middle) * 4]! < 70) pupil = true;
                for (let x = middle - radius; x <= middle + radius; x++) {
                    if (bright(x, y)) glint = true;
                }
            }
            expect(pupil).toBe(true);
        }
    }
});

test("the portrait keeps its expression and chin shadow without the detail image", () => {
    const size = portraitSize;
    const { ctx, readOutput } = createTestRasterContext(size, size);
    paintFaces(ctx, avatarFaces(parts), { ...portrait, yaw: 0, tilt: 0 });
    const { data } = readOutput()!;
    // Compare each ink stroke with nearby bare skin across a strip, not a single texel.
    function tone([x, y]: [number, number]) {
        let sum = 0;
        for (let dx = -6; dx <= 6; dx++) sum += data[4 * (y * size + x + dx) + 1]!;
        return sum / 13;
    }
    const bridge = tone(onHead(0, 2.8661));
    for (const x of [-.057, .057]) {
        expect(tone(onHead(x, 2.9448))).toBeLessThan(bridge * .7);
    }
    const upperLip = tone(onHead(0, 2.8288));
    expect(tone(onHead(0, 2.8445))).toBeLessThan(upperLip * .9);
    expect(tone(onHead(0, 2.815))).toBeLessThan(upperLip * .85);

    // The chin shadow narrows to a point. Only the center of the neck stays
    // dark here, and the skin below it must return to the light.
    const tip = tone(onNeck(0, 2.7148));
    const sides = (tone(onNeck(-.0413, 2.7148)) + tone(onNeck(.0413, 2.7148))) / 2;
    expect(tip).toBeLessThan(.75 * sides);
    expect(tip).toBeLessThan(.75 * tone(onNeck(0, 2.6991)));
});

test("posed cloth retains the same UVs in the sprite and WebGL preview", () => {
    const leg = parts.find(part => part.binding === "leg")!;
    const moving = poseAvatar([leg], "run-2", joints)[0]!;
    expect(moving.detailUVs).toBe(leg.detailUVs);
    const { vertices } = packAvatarVertices([moving]);
    const faces = avatarFaces([moving]);
    expect(faces.every((face, i) => face.detailUVs?.every((uv, j) => {
        const index = moving.faces[3 * i + j]!;
        const at = index * avatarVertexStride;
        return uv[0] === leg.detailUVs![2 * index] && uv[1] === leg.detailUVs![2 * index + 1] && vertices[at + 16] === -1 &&
            vertices[at + 13] === Math.fround(uv[0]) && vertices[at + 14] === Math.fround(uv[1]);
    }))).toBe(true);
});

test("UV paint samples from the top left and modulates the vertex dye only once", () => {
    const { ctx, readOutput } = createTestRasterContext(12, 12);
    const face = avatarFaces([{
        color: "#ffffff", vertices: packVec3s([[-1,-1,0], [1,-1,0], [0,1,0]]), faces: Uint32Array.of(0, 1, 2),
        vertexColors: packVec3s([[.4,.4,.4], [.4,.4,.4], [.4,.4,.4]]),
        paintMasks: packVec3s([[1,0,0], [1,0,0], [1,0,0]]),
        detailUVs: Float64Array.of(.25, .25, .25, .25, .25, .25),
    }]);
    const texture = ctx.createImageData(2, 2);
    texture.data.set([128, 64, 32, 255]);
    paintFaces(ctx, face, { yaw: 0, tilt: 0, center: 0, zoom: 1 }, {
        texture, signature: study, dyes: { coat: [0,1,1], skin: [1,1,1], light: 1, highlights: 0 },
    });
    const center = 4 * (6 * 12 + 6);
    const [r, g, b, alpha] = readOutput()!.data.subarray(center, center + 4);
    expect(alpha).toBe(255);
    expect(r).toBeGreaterThan(95);
    expect(Math.abs(r! - g! * 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(r! - b! * 4)).toBeLessThanOrEqual(2);
});

test("the decoder rejects truncated detail streams and unknown UV versions", () => {
    const raw = encoded.leg!;
    const marker = raw.length - 4 - 4 * v3(parts.find(part => part.binding === "leg")!.vertices).length;
    expect(String.fromCharCode(...raw.subarray(marker, marker + 4))).toBe("UV01");
    const unknown = raw.slice();
    unknown.set(new TextEncoder().encode("UV02"), marker);
    for (const bad of [raw.subarray(0, -1), unknown]) {
        expect(() => decodeMesh(bad)).toThrow("Invalid avatar texture stream");
    }
});

function spans(boots: RigMesh, side: number) {
    const vertices = v3(boots.vertices).filter(([x]) => x * side > 0);
    const [x, y, z] = vertices[0]!;
    return vertices.map(([a, b, c]) => Math.hypot(a-x, b-y, c-z));
}

test.each(["walk", "run"] as const)("each complete boot stays rigid throughout %s, including its inner edge", gait => {
    const boot = parts.find(part => part.binding === "boot")!;
    for (const side of [-1, 1]) {
        const rest = spans(boot, side);
        expect(rest.length).toBeGreaterThan(0);
        for (const frame of gaitFrames) {
            const posed = poseAvatar([boot], gaitPose(gait, frame), joints)[0]!;
            const moved = spans(posed, side);
            expect(moved.length).toBe(rest.length);
            expect(moved.every((value, i) => Math.abs(value - rest[i]!) < 1e-8)).toBe(true);
        }
    }
});

test("binding keeps the satchel at the hip when the hand swings past it", () => {
    const point: Vec3 = [-.41, joints.hip, .07];
    const sample = { color: "#ffffff", vertices: packVec3s([point]), faces: new Uint32Array() };
    const [bag, hand] = poseAvatar([{ ...sample, binding: "body" }, { ...sample, binding: "arm" }], "run-4", joints);
    expect(vec3At(bag!.vertices, 0)).toEqual(point);
    expect(vec3At(hand!.vertices, 0)[2]).toBeGreaterThan(point[2]);
});

test("generated Mira fits the Storybook sprite without a projection image", () => {
    const { ctx, readOutput } = createTestRasterContext(spriteWidth, spriteHeight);
    paintFaces(ctx, avatarFaces(parts), spriteView(study, 1), undefined,
        { outline: true, supersample: 2 });
    const { width, height, data } = readOutput()!;
    const occupied = (y: number) => data.subarray(y * width * 4, (y+1) * width * 4).some((n, i) => i % 4 === 3 && n > 0);
    expect(occupied(0)).toBe(false);
    expect(occupied(height - 1)).toBe(false);
    expect(occupied(Math.floor(height / 2))).toBe(true);
});

const framed = [
    ...outfits.map(outfit => ({ ...outfit, style: defaultWardrobe })),
    { name: "mira-promenade", style: tallest, model: tailorFigure(castStudy("mira-promenade")!, outfits[1].model, tallest) },
] as const;

test.each(framed)("$name fits inside the outlined sprite in every heading throughout a stride", ({ model, name, style }) => {
    for (const gait of ["walk", "run"] as const) for (const frame of gaitFrames) {
        const pose = gaitPose(gait, frame);
        const posed = poseAvatar(model, pose, rigJoints(name, style));
        for (const direction of headings) {
            const view = spriteView(name, direction);
            const { transform, unit } = avatarRasterProjection(view, spriteHeight);
            expect(posed.every(mesh => v3(mesh.vertices).every(vertex => {
                const [x, y] = transform(vertex, view.center);
                return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
            })), `${pose} direction ${direction}`).toBe(true);
        }
    }
});
