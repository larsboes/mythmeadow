import { describe, expect, test } from "bun:test";
import { districts } from "../../domain/valley-map";
import { standingHeight } from "../../client/world3d/avatar-actors";
import { GARDEN_PLOTS, Zone } from "../../domain/map";
import { playerRing } from "../../client/world3d/soft-shapes";
import { propShapes } from "../../client/world3d/prop-shapes";
import { DECK_TOP, DetailKind, districtDetail } from "../../client/world3d/detail";
import { districtSampler } from "../../client/world3d/district-meshes";
import { LEVEL_RISE, stairClimb, Surface } from "../../client/world3d/terrain-mesh";
import { STAIR_STEPS, treadHeight } from "../../client/world3d/stair-mesh";
import { meshDistrict } from "../../client/world3d/district-parts";
import { LEVEL_HEIGHT } from "../../client/world3d/scene-state";
import type { AvatarTrack } from "../../client/world3d/avatar-motion";
import { defaultWardrobe } from "../../domain/characters";
import { times } from "../../domain/valley-events";
import { avatarGaitFrames, avatarHeight, createAvatarLooks } from "../../client/world3d/avatar-looks";
import type { SceneKit } from "../../client/world3d/scene-kit";
import { avatarShape, modelHeight, posedAvatarShape } from "../../client/world3d/avatar-meshes";
import { playerOrbit, qualityTiers } from "../../client/world3d/quality";
import { lightFor, valleyLight } from "../../client/world3d/lighting";
import { FLOATS_PER_VERTEX } from "../../client/world3d/terrain-mesh";
import { avatarModel } from "../../client/render/avatar/avatar-models";
import { framePolicy, fullShadows, needsWideView, shadowRange } from "../../client/world3d/frame-policy";
import { gaitPose } from "../../client/render/avatar/avatar-gait";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import { loadSignatureMesh, rigJoints, signatureDyes, signatureFor } from "../../client/render/avatar/avatar-signatures";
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

    test("walk meshes reuse the rest paint without changing a dyed, textured vertex", async () => {
        const signature = signatureFor(0, defaultWardrobe)!;
        await loadSignatureMesh(signature);
        const parts = avatarModel(0, defaultWardrobe);
        const dyes = signatureDyes(signature, defaultWardrobe);
        const wash = { width: 1, height: 1, data: new Uint8ClampedArray([80, 90, 110, 255]) } as ImageData;
        const rest = avatarShape(parts, 1, dyes, wash);
        const walk = poseAvatar(parts, gaitPose("walk", 2), rigJoints(signature, defaultWardrobe));
        const packed = posedAvatarShape(walk, 1, rest.color);
        expect(packed.color).toBe(rest.color);
        const reference = avatarShape(walk, 1, dyes, wash);
        expect(packed.color.every((channel, i) => channel === reference.color[i])).toBe(true);
        expect(() => posedAvatarShape([], 1, rest.color)).toThrow();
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

    test("a villager look promoted to a player keeps its rest mesh and queues one gait", async () => {
        let added = 0;
        const kit = { meshes: { add: () => added++ } } as unknown as SceneKit;
        await loadSignatureMesh(signatureFor(0, defaultWardrobe)!);
        for (const promoteEarly of [false, true]) {
            const looks = createAvatarLooks(kit, false);
            const first = added;
            const rest = looks.lookFor(0, defaultWardrobe);
            const drain = async () => {
                await new Promise(resolve => setTimeout(resolve, 0));
                while (!looks.idle()) looks.buildNext();
            };
            if (!promoteEarly) await drain();
            for (let i = 0; i < 2; i++) expect(looks.lookFor(0, defaultWardrobe, true)).toBe(rest);
            await drain();
            expect(Number(rest.poses.get("rest"))).toBe(first);
            expect(added - first).toBe(1 + avatarGaitFrames.length);
        }
    });

    test("rain dims the sun and fill without changing the dry light", () => {
        for (const time of times) {
            const dry = valleyLight[time], wet = lightFor(time, "rain");
            expect(wet.lux).toBeLessThan(dry.lux);
            expect(wet.ambientBrightness).toBeLessThan(dry.ambientBrightness);
            expect(lightFor(time, "clear")).toBe(dry);
            expect(lightFor(time, "petals")).toBe(dry);
        }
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

    test("idle ticks skip alternate frames but loading, input and another walker wake immediately", () => {
        const state = { avatars: new Map<number, AvatarTrack>() };
        let loading = false;
        const policy = framePolicy(state, () => loading);
        expect(policy.shouldStep(16, 0)).toBe(true);
        expect(policy.shouldStep(2000, 1983)).toBe(false);
        expect(policy.shouldStep(2016, 1983)).toBe(true);
        policy.wake(2020);
        expect(policy.shouldStep(2033, 2016)).toBe(true);
        loading = true;
        expect(policy.shouldStep(4000, 3983)).toBe(true);
        loading = false;
        state.avatars.set(2, track(0, 0, 1, 0, false, 6000));
        expect(policy.shouldStep(6016, 6000)).toBe(true);
        expect(policy.shouldStep(8016, 8000)).toBe(false);
    });

    test("both tiers frame a visible walker and allow a closer full-body view", () => {
        const { distance, minDistance, maxDistance, pitch } = playerOrbit;
        for (const { fov } of Object.values(qualityTiers)) {
            // Approximate the silhouette at the orbit target's depth, without the marker or shadow.
            const projectedHeight = avatarHeight * Math.cos(pitch) / (2 * Math.tan(fov * Math.PI / 360));
            expect(projectedHeight / distance).toBeGreaterThan(0.15);
            expect(projectedHeight / minDistance).toBeGreaterThan(0.3);
            expect(projectedHeight / minDistance).toBeLessThan(0.5);
        }
        expect(minDistance).toBeLessThan(distance);
        expect(maxDistance).toBe(60);
    });

    test("walking keeps the inner ring until a wide view, high ground or a low orbit", () => {
        expect(needsWideView(0, 0, 0, 0)).toBe(false);
        expect(needsWideView(7, Math.sin(0.63), 1280, 800)).toBe(false);
        expect(needsWideView(7, Math.sin(0.63), 2400, 800)).toBe(true);
        expect(needsWideView(12, Math.sin(0.63), 1280, 800)).toBe(true);
        expect(needsWideView(5, Math.sin(0.35), 1280, 800)).toBe(true);
    });

    test("near shadows preserve split distances and return to full reach on zoom or low pitch", () => {
        const tangent = Math.tan(Math.PI / 12);
        const near = shadowRange(7, Math.sin(0.63), tangent, true);
        expect(near.numCascades).toBeLessThan(fullShadows.numCascades);
        const ratio = (range: typeof fullShadows) =>
            (range.maximumDistance / range.firstCascadeFarBound) ** (1 / (range.numCascades - 1));
        expect(ratio(near)).toBeCloseTo(ratio(fullShadows), 10);
        expect(shadowRange(23, Math.sin(0.63), tangent, false)).toBe(fullShadows);
        expect(shadowRange(7, Math.sin(0.35), tangent, false)).toBe(fullShadows);
    });

    test("the ring clears the furrows on each raised bed and leaves the player's feet visible", () => {
        // The soil height is sampled out to this radius, so the whole ring must lie within it.
        const soilReach = 0.36;
        const plot = propShapes.plot!().vertices;
        let soil = 0;
        for (let i = 0; i < plot.length; i += FLOATS_PER_VERTEX) {
            if (Math.hypot(plot[i]!, plot[i + 2]!) < soilReach) soil = Math.max(soil, plot[i + 1]!);
        }
        const ring = playerRing().vertices;
        expect(ring.length).toBeGreaterThan(0);
        let bottom = Infinity, inner = Infinity, outer = 0;
        for (let i = 0; i < ring.length; i += FLOATS_PER_VERTEX) {
            const radius = Math.hypot(ring[i]!, ring[i + 2]!);
            inner = Math.min(inner, radius);
            outer = Math.max(outer, radius);
            bottom = Math.min(bottom, ring[i + 1]!);
        }
        expect(inner).toBeGreaterThan(0.2);
        expect(outer).toBeLessThan(soilReach);
        for (const [x, z] of GARDEN_PLOTS) {
            const feet = standingHeight({ ...track(x, z, x, z, false), zone: Zone.Farm, fromLift: 0, toLift: 0 }, 1000, false);
            expect(feet).toBeCloseTo(soil, 2);
            expect(bottom + feet).toBeGreaterThan(soil);
        }
    });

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

describe("world3d walkers on stone steps", () => {
    /** Every stair with a landing in the valley, with its climb direction, in world tiles. */
    const stairs = districts.flatMap((region, zone) => {
        const [ox, oz] = region.origin;
        return Array.from({ length: region.size * region.size }, (_, i) => {
            const [sx, sz] = [ox + (i % region.size), oz + Math.floor(i / region.size)];
            const climb = stairClimb(districtSampler, sx, sz);
            return climb ? [{ zone, sx, sz, ...climb, name: `${region.name} ${sx - ox},${sz - oz}` }] : [];
        }).flat();
    });
    const lift = (level: number) => level * LEVEL_HEIGHT;
    const step = (zone: number, fromX: number, fromZ: number, x: number, z: number, fromLevel: number, toLevel: number): AvatarTrack => ({
        zone, fromX, fromZ, fromLift: lift(fromLevel), x, z, toLift: lift(toLevel), startedAt: 0, durationMs: 100,
        appearance: 0, style: defaultWardrobe, activeCompanion: 0, companionShiny: 0, running: 0, stridePhase: 0,
        strideWeight: 0, strideLift: lift(fromLevel), toolUse: 0, toolStartedAt: 0, direction: 0,
    });
    /** The heights of the stair mesh's level tops inside the stair tile: treads, as drawn. */
    const treadTops = (sx: number, sz: number) => {
        const cliff = meshDistrict(districtSampler, [sx - 1, sz - 1], 3).find((part) => part.surface === Surface.Cliff)!.vertices;
        const tops = new Set<number>();
        for (let i = 0; i < cliff.length; i += FLOATS_PER_VERTEX) {
            const inside = cliff[i]! > sx - 0.01 && cliff[i]! < sx + 1.01 && cliff[i + 2]! > sz - 0.01 && cliff[i + 2]! < sz + 1.01;
            if (inside && cliff[i + 5]! > 0.999) tops.add(Number(cliff[i + 1]!.toFixed(4)));
        }
        return [...tops];
    };
    test("the valley has stone steps in several districts", () => {
        expect(new Set(stairs.map(({ zone }) => zone)).size).toBeGreaterThan(3);
    });

    test("a walker at rest on any stairs stands on a tread the mesh draws", () => {
        for (const { zone, sx, sz, name } of stairs) {
            const low = districtSampler(sx, sz)!.level;
            const feet = standingHeight(step(zone, sx, sz, sx, sz, low, low), 1000, false);
            expect(feet, name).toBeCloseTo(treadHeight(districtSampler, sx + 0.5, sz + 0.5)!, 6);
            expect(treadTops(sx, sz).some((top) => Math.abs(top - feet) < 0.002), name).toBe(true);
        }
    });

    test("climbing any stairs from the foot to the landing follows each tread and never jumps", () => {
        for (const { zone, sx, sz, dx, dz, name } of stairs) {
            const foot = districtSampler(sx - dx, sz - dz);
            expect(foot, name).toBeDefined();
            if (!foot) continue;
            const low = districtSampler(sx, sz)!.level;
            const up = [step(zone, sx - dx, sz - dz, sx, sz, foot.level, low), step(zone, sx, sz, sx + dx, sz + dz, low, low + 1)];
            let previous = standingHeight(up[0]!, 0, false);
            let worst = 0, jump = 0;
            for (const track of up) {
                for (let t = 0; t <= 100; t++) {
                    const feet = standingHeight(track, t, false);
                    jump = Math.max(jump, Math.abs(feet - previous));
                    previous = feet;
                    const [x, z] = [track.fromX + (track.x - track.fromX) * t / 100 + 0.5, track.fromZ + (track.z - track.fromZ) * t / 100 + 0.5];
                    const tread = treadHeight(districtSampler, x, z);
                    // Away from a riser, the feet rest on the tread under them, not on the room's even ramp.
                    const nearRiser = Math.abs(((x - sx) * dx + (z - sz) * dz) * STAIR_STEPS - Math.round(((x - sx) * dx + (z - sz) * dz) * STAIR_STEPS)) < 0.13 * STAIR_STEPS;
                    if (tread !== undefined && !nearRiser && Math.floor(x) === sx && Math.floor(z) === sz) worst = Math.max(worst, Math.abs(feet - tread));
                }
            }
            expect(jump, name).toBeLessThan(0.03);
            expect(worst, name).toBeLessThan(0.01);
            // A landing that is itself a stair has a riser at its middle: the feet end between its two treads.
            const [lx, lz] = [sx + dx + 0.5, sz + dz + 0.5];
            const [below, above] = [-0.01, 0.01].map((d) => treadHeight(districtSampler, lx + dx * d, lz + dz * d) ?? (low + 1) * LEVEL_RISE);
            expect(previous, name).toBeGreaterThanOrEqual(below! - 1e-6);
            expect(previous, name).toBeLessThanOrEqual(above! + 1e-6);
        }
    });
});
