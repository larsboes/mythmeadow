import { describe, expect, test } from "bun:test";
import { defaultWardrobe } from "../../domain/characters";
import { times } from "../../domain/valley-events";
import { avatarHeight } from "../../client/world3d/avatar-actors";
import { avatarShape, modelHeight } from "../../client/world3d/avatar-meshes";
import { valleyLight } from "../../client/world3d/lighting";
import { FLOATS_PER_VERTEX } from "../../client/world3d/terrain-mesh";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, rigJoints, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { ellipsoid, type Mesh } from "../../client/render/mesh";

function faceAgreesWithNormals(vertices: Float32Array, indices: Uint32Array, triangle: number) {
    const corner = (k: number) => {
        const o = indices[triangle * 3 + k]! * FLOATS_PER_VERTEX;
        return { p: [vertices[o]!, vertices[o + 1]!, vertices[o + 2]!], n: [vertices[o + 4]!, vertices[o + 5]!, vertices[o + 6]!] };
    };
    const [a, b, c] = [corner(0), corner(1), corner(2)];
    const u = b.p.map((x, i) => x - a.p[i]!), v = c.p.map((x, i) => x - a.p[i]!);
    const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    return cross[0]! * a.n[0]! + cross[1]! * a.n[1]! + cross[2]! * a.n[2]! >= 0;
}

describe("world3d avatars", () => {
    test("packing orients every face with its normals and scales the model", () => {
        const ball = ellipsoid(["#c08040", [0, 1, 0], [0.5, 1, 0.5]], { rings: 8, sides: 12 });
        const reversed: Mesh = { ...ball, faces: ball.faces.map(([a, b, c]) => [a, c, b]) };
        for (const mesh of [ball, reversed]) {
            const shape = avatarShape([mesh], 0.5);
            expect(shape.color.length).toBe(mesh.vertices.length * 4);
            for (let t = 0; t < mesh.faces.length; t++) expect(faceAgreesWithNormals(shape.vertices, shape.indices, t)).toBe(true);
            expect(shape.vertices[1]).toBeCloseTo(1, 5);
        }
        expect(modelHeight([ball])).toBeCloseTo(2, 5);
    });

    test("a fitted look packs to the player height with dyed linear colors", async () => {
        const signature = signatureFor(0, defaultWardrobe)!;
        await loadSignatureMesh(signature);
        const rest = poseAvatar(avatarModel(0, defaultWardrobe), "rest", rigJoints(signature, defaultWardrobe));
        const shape = avatarShape(rest, avatarHeight / modelHeight(rest));
        let top = 0;
        for (let o = 1; o < shape.vertices.length; o += FLOATS_PER_VERTEX) top = Math.max(top, shape.vertices[o]!);
        expect(top).toBeCloseTo(avatarHeight, 5);
        expect(shape.color.every((channel) => channel >= 0 && channel <= 1)).toBe(true);
    });

    test("every valley time has a light", () => {
        for (const time of times) expect(valleyLight[time].lux).toBeGreaterThan(0);
    });
});
