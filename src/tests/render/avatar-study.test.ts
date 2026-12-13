import { expect, test } from "bun:test";
import encoded from "../../../art/characters/meshes/mira-study";
import { defaultWardrobe, characters, readWardrobe } from "../../domain/characters";
import { spriteHeight, spriteView, spriteWidth } from "../../client/render/avatar/avatar-bake";
import { headings } from "../../client/render/scene/heading";
import { gaitFrames, gaitPose } from "../../client/render/avatar/avatar-gait";
import { decodeLook } from "../../client/render/avatar/avatar-mesh-codec";
import { avatarProjectionUrl } from "../../client/render/avatar/avatar-projection";
import { avatarFaces, avatarRasterProjection, paintFaces } from "../../client/render/avatar/avatar-raster";
import { poseAvatar, type RigMesh } from "../../client/render/avatar/avatar-rig";
import { rigJoints, signatureFor } from "../../client/render/avatar/avatar-signatures";
import type { Vec3 } from "../../client/render/mesh";
import { createTestRasterContext } from "./raster-fixture";

const study = "mira-study";
const mira = characters.findIndex(({ name }) => name === "Mira");
const parts = decodeLook(encoded);
const joints = rigJoints(study);

test("only the study build selects generated Mira, and only with supported paint edits", () => {
    const expected = import.meta.env.VITE_AVATAR_STUDY === "mira" ? study : "mira";
    expect(signatureFor(mira, defaultWardrobe)).toBe(expected);
    expect(signatureFor(mira, readWardrobe({ coat: 1, hair: 2, skin: 1 }))).toBe(expected);
    expect(signatureFor(mira, readWardrobe({ footwear: 1 }))).toBe("mira");
    expect(signatureFor(mira, readWardrobe({ headwear: 1 }))).toBe("mira-autumn");
    expect(signatureFor(mira, readWardrobe({ eyes: 2 }))).toBe("mira");
});

test("Mira uses surface paint, never the hand in the side projection", () => {
    expect(avatarProjectionUrl(study)).toBeUndefined();
    expect(parts.map(part => part.binding)).toEqual(["body", "arm", "leg", "boot"]);
    for (const part of parts) {
        expect(part.textureWeights?.length).toBe(part.vertices.length);
        expect(part.textureWeights?.every(weight => weight === 0)).toBe(true);
        expect(part.vertexColors?.every(color => color.every(c => c >= 0 && c <= 1))).toBe(true);
        expect(avatarFaces([part]).every(face => face.normal.every(Number.isFinite))).toBe(true);
    }
    const channels = parts.flatMap(part => part.paintMasks!);
    for (const channel of [0, 1, 2]) expect(channels.some(mask => mask[channel] === 1)).toBe(true);
    expect(channels.every(([r, g, b]) => r + g + b <= 1)).toBe(true);
});

function spans(boots: RigMesh, side: number) {
    const vertices = boots.vertices.filter(([x]) => x * side > 0);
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
    const sample = { color: "#ffffff", vertices: [point], faces: [] };
    const [bag, hand] = poseAvatar([{ ...sample, binding: "body" }, { ...sample, binding: "arm" }], "run-4", joints);
    expect(bag!.vertices[0]).toEqual(point);
    expect(hand!.vertices[0]![2]).toBeGreaterThan(point[2]);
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

test("Mira's whole stride fits inside the outlined sprite in every heading", () => {
    for (const gait of ["walk", "run"] as const) for (const frame of gaitFrames) {
        const pose = gaitPose(gait, frame);
        const posed = poseAvatar(parts, pose, joints);
        for (const direction of headings) {
            const view = spriteView(study, direction);
            const { transform, unit } = avatarRasterProjection(view, spriteHeight);
            expect(posed.every(mesh => mesh.vertices.every(vertex => {
                const [x, y] = transform(vertex, view.center);
                return Math.abs(x * unit) < spriteWidth / 2 - 1 && Math.abs(y * unit) < spriteHeight / 2 - 1;
            })), `${pose} direction ${direction}`).toBe(true);
        }
    }
});
