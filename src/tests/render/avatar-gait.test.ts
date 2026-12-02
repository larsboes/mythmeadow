import { expect, test } from "bun:test";
import { gaitContactTravel, gaitFrame, gaitPhase, gaitPose, gaitRiseWeight, gaitStrideTiles, type Gait, strideAt } from "../../client/render/avatar/avatar-gait";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import type { Mesh } from "../../client/render/mesh";

test("gait samples follow rendered distance through partial segments and a support change", () => {
    const stride = gaitStrideTiles("walk");
    const halfway = gaitPhase(0, stride / 2, "walk");
    expect(gaitFrame(halfway)).toBe(2);
    const next = gaitPhase(halfway, stride / 2, "walk");
    expect(gaitFrame(next)).toBe(4);
    expect(gaitFrame(gaitPhase(next, stride / 2, "walk"))).toBe(6);
    expect(gaitFrame(gaitPhase(next, stride, "walk"))).toBe(0);
});

test.each(["walk", "run"] satisfies Gait[])("%s stance retreats evenly at ground height on either foot", (gait) => {
    for (const [side, frames] of [[-1, [0, 1, 2, 3, 4]], [1, [4, 5, 6, 7, 0]]] as const) {
        // A fully weighted heel under the pivot is the rig's reference contact, not a fitted shoe mesh.
        const heel: Mesh = { color: "#000000", faces: [], vertices: [[side * .18, .05, 0]] };
        const points = frames.map((frame) => poseAvatar([heel], gaitPose(gait, frame))[0]!.vertices[0]!);
        const start = points[0]![2], end = points[4]![2];
        expect(start).toBeGreaterThan(end);
        for (const [i, [x, y, z]] of points.entries()) {
            expect(x).toBeCloseTo(heel.vertices[0]![0]);
            expect(y).toBeCloseTo(heel.vertices[0]![1]);
            expect(z).toBeCloseTo(start + (end - start) * i / (points.length - 1));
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
