import { expect, test } from "bun:test";
import { gaitContactTravel, gaitFrame, gaitPhase, gaitPose, gaitRiseWeight, gaitStrideTiles, type Gait, strideAt } from "../../client/render/avatar/avatar-gait";
import { poseAvatar, standardJoints, type RigJoints } from "../../client/render/avatar/avatar-rig";
import { packMesh, unpackVec3s, vec3At } from "../../client/render/mesh";

test("gait samples follow rendered distance through partial segments and a support change", () => {
    const stride = gaitStrideTiles("walk");
    expect(stride).toBeGreaterThanOrEqual(1.4);
    expect(gaitStrideTiles("run")).toBeGreaterThan(stride);
    const halfway = gaitPhase(0, stride / 2, "walk");
    expect(gaitFrame(halfway)).toBe(2);
    const next = gaitPhase(halfway, stride / 2, "walk");
    expect(gaitFrame(next)).toBe(4);
    expect(gaitFrame(gaitPhase(next, stride / 2, "walk"))).toBe(6);
    expect(gaitFrame(gaitPhase(next, stride, "walk"))).toBe(0);
});

// A storybook body with a shorter leg and a lower shoulder line.
const shortLegs: RigJoints = { hip: 1.395, knee: .807, shoulder: 2.389, elbow: 1.956 };
const rigs = [["walk", standardJoints], ["run", standardJoints], ["walk", shortLegs], ["run", shortLegs]] as const;

test.each(rigs)("%s stance retreats evenly at ground height on either foot (hip %#)", (gait, joints) => {
    for (const [side, frames] of [[-1, [0, 1, 2, 3, 4]], [1, [4, 5, 6, 7, 0]]] as const) {
        // A fully weighted heel under the pivot is the rig's reference contact, not a fitted shoe mesh.
        const heel = packMesh({ color: "#000000", faces: [], vertices: [[side * .18, .05, 0]] });
        const points = frames.map((frame) => vec3At(poseAvatar([heel], gaitPose(gait, frame), joints)[0]!.vertices, 0));
        const start = points[0]![2], end = points[4]![2];
        expect(start).toBeGreaterThan(end);
        for (const [i, [x, y, z]] of points.entries()) {
            expect(x).toBeCloseTo(vec3At(heel.vertices, 0)[0]);
            expect(y).toBeCloseTo(vec3At(heel.vertices, 0)[1]);
            expect(z).toBeCloseTo(start + (end - start) * i / (points.length - 1));
        }
    }
});

test.each(["walk", "run"] satisfies Gait[])("%s keeps each shoe rigid, including its inner edge near the midline", (gait) => {
    for (const side of [-1, 1] as const) {
        // Inner sole edge, outer sole edge, toe and heel of one foot below the knee.
        const shoe = packMesh({ color: "#000000", faces: [], vertices: [
            [side * .07, .02, .02], [side * .27, .02, .02], [side * .18, .03, .26], [side * .18, .05, -.08],
        ] });
        const rest = unpackVec3s(shoe.vertices);
        const span = (a: number, b: number, points: readonly (readonly number[])[]) =>
            Math.hypot(points[a]![0]! - points[b]![0]!, points[a]![1]! - points[b]![1]!, points[a]![2]! - points[b]![2]!);
        for (const frame of [0, 1, 2, 3, 4, 5, 6, 7] as const) {
            const posed = unpackVec3s(poseAvatar([shoe], gaitPose(gait, frame))[0]!.vertices);
            for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3]] as const) {
                expect(span(a, b, posed)).toBeCloseTo(span(a, b, rest), 3);
            }
        }
    }
});

test("passing separates planted and swing legs, and running has a longer reach", () => {
    const planted = strideAt(.25, -1, false);
    const swing = strideAt(.25, 1, false);
    expect(swing.lift).toBeGreaterThan(planted.lift);
    expect(swing.knee).toBeLessThan(planted.knee);
    expect(strideAt(0, -1, true).pitch).toBeLessThan(strideAt(0, -1, false).pitch);
    expect(strideAt(0, -1, false).pitch).toBe(strideAt(.5, 1, false).pitch);
});

test.each(["walk", "run"] satisfies Gait[])("%s releases stair elevation smoothly before either heel takes over", (gait) => {
    for (const contact of [.5, 1]) {
        expect(gaitRiseWeight(contact - .375)).toBe(1);
        expect(gaitRiseWeight(contact - .125)).toBe(.5);
        const before = contact - .0001;
        const beforeRise = gaitContactTravel(gait, before) * gaitRiseWeight(before);
        const afterRise = gaitContactTravel(gait, contact % 1) * gaitRiseWeight(contact % 1);
        expect(beforeRise).toBeCloseTo(afterRise, 4);
    }
});
