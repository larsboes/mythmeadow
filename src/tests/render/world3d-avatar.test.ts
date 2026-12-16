import { describe, expect, test } from "bun:test";
import { districts } from "../../domain/valley-map";
import { standingHeight } from "../../client/world3d/avatar-actors";
import { DECK_TOP, DetailKind, districtDetail } from "../../client/world3d/detail";
import { districtSampler } from "../../client/world3d/district-meshes";
import { LEVEL_RISE } from "../../client/world3d/terrain-mesh";
import { LEVEL_HEIGHT } from "../../client/render/scene/projection";
import type { AvatarTrack } from "../../client/render/scene/avatar-motion";
import { defaultWardrobe } from "../../domain/characters";
import { times } from "../../domain/valley-events";
import { avatarGaitFrames, avatarHeight, createAvatarLooks } from "../../client/world3d/avatar-looks";
import type { SceneKit } from "../../client/world3d/scene-kit";
import { avatarShape, modelHeight } from "../../client/world3d/avatar-meshes";
import { valleyLight } from "../../client/world3d/lighting";
import { FLOATS_PER_VERTEX } from "../../client/world3d/terrain-mesh";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, rigJoints, signatureFor } from "../../client/render/avatar/avatar-signatures";
import { ellipsoid, packFaces, type Mesh } from "../../client/render/mesh";
import { tris, v3 } from "./mesh-tuples";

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
        const reversed: Mesh = { ...ball, faces: packFaces(tris(ball.faces).map(([a, b, c]) => [a, c, b])) };
        for (const mesh of [ball, reversed]) {
            const shape = avatarShape([mesh], 0.5);
            expect(shape.color.length).toBe(v3(mesh.vertices).length * 4);
            for (let t = 0; t < tris(mesh.faces).length; t++) expect(faceAgreesWithNormals(shape.vertices, shape.indices, t)).toBe(true);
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

    test("loaded looks prepare one step per frame, rest poses before walk frames", async () => {
        let added = 0;
        const kit = { meshes: { add: () => added++ } } as unknown as SceneKit;
        const looks = createAvatarLooks(kit, false);
        const appearances = [0, 2];
        await Promise.all(appearances.map((appearance) => loadSignatureMesh(signatureFor(appearance, defaultWardrobe)!)));
        const shown = appearances.map((appearance) => looks.lookFor(appearance, defaultWardrobe, true));
        await new Promise((resolve) => setTimeout(resolve, 0));
        const rests = () => shown.filter((look) => look.poses.has("rest")).length;
        expect(rests()).toBe(0);
        // Each look reads its image, then builds its rest pose: four steps, never more than one mesh a frame.
        const restsByFrame: number[] = [];
        for (let frame = 0; frame < 4; frame++) {
            const before = added;
            looks.buildNext();
            expect(added - before).toBeLessThanOrEqual(1);
            restsByFrame.push(rests());
        }
        expect(restsByFrame).toEqual([0, 0, 1, 2]);
        for (let frame = 0; frame < avatarGaitFrames.length * shown.length; frame++) looks.buildNext();
        for (const look of shown) expect(look.poses.size).toBe(1 + avatarGaitFrames.length);
    });

    test("every valley time has a light", () => {
        for (const time of times) expect(valleyLight[time].lux).toBeGreaterThan(0);
    });
});

describe("world3d walkers on planks", () => {
    const zone = districts.findIndex(({ spans }) => spans.length > 0);
    const { origin: [ox, oz], spans: [span] } = districts[zone]!;
    // The first deck tile past the start of the span, and the end tile before it, in world tiles.
    const tile = (run: number) => span!.axis === "x" ? [ox + run, oz + span!.line] as const : [ox + span!.line, oz + run] as const;
    const [deckX, deckZ] = tile(span!.from + 1);
    const [endX, endZ] = tile(span!.from);
    const deckLift = span!.level * LEVEL_HEIGHT;
    const track = (fromX: number, fromZ: number, x: number, z: number, deck: boolean, startedAt = 0): AvatarTrack => ({
        zone, fromX, fromZ, fromLift: deckLift, x, z, toLift: deckLift, deck: deck ? 1 : undefined, startedAt, durationMs: 100,
        appearance: 0, style: defaultWardrobe, activeCompanion: 0, companionShiny: 0, running: 0, stridePhase: 0,
        strideWeight: 0, strideLift: deckLift, toolUse: 0, toolStartedAt: 0, direction: 0,
    });
    const plankTops = (x: number, z: number) => districtDetail(districts[zone]!, districtSampler)
        .filter((piece) => piece.kind === DetailKind.Plank && piece.x >= x && piece.x < x + 1 && piece.z >= z && piece.z < z + 1)
        .map((piece) => piece.y + piece.scale[1] / 2);

    test("a walker on a rope-bridge deck stands on the plank tops", () => {
        const tops = plankTops(deckX, deckZ);
        expect(tops.length).toBe(3);
        const feet = standingHeight(track(deckX, deckZ, deckX, deckZ, true), 1000, false);
        for (const top of tops) expect(feet).toBeCloseTo(top, 6);
        expect(feet).toBeCloseTo(span!.level * LEVEL_RISE + DECK_TOP, 6);
    });

    test("stepping onto the deck rises smoothly from the bank to the planks", () => {
        // The end tile is ground at the deck's level; the walker starts there and reaches the planks with the step.
        expect(plankTops(endX, endZ)).toEqual([]);
        const onto = track(endX, endZ, deckX, deckZ, true);
        const ground = span!.level * LEVEL_RISE;
        expect(standingHeight(onto, 0, false)).toBeCloseTo(ground, 6);
        expect(standingHeight(onto, 50, false)).toBeCloseTo(ground + DECK_TOP / 2, 6);
        expect(standingHeight(onto, 100, false)).toBeCloseTo(ground + DECK_TOP, 6);
    });
});
