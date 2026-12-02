import { expect, test } from "bun:test";
import { gaitFrame, gaitPhase, gaitPose, type Gait, strideAt } from "../../client/render/avatar/avatar-gait";
import { poseAvatar } from "../../client/render/avatar/avatar-rig";
import type { Mesh } from "../../client/render/mesh";

test("gait samples follow rendered distance and continue through prediction, confirmation, and a turn", () => {
    const first = { lead: false, fromX: 5, fromZ: 4, x: 6, z: 4 };
    const next = { lead: true, fromX: 6, fromZ: 4, x: 6, z: 5 };
    expect(gaitFrame(gaitPhase(first, 5, 4))).toBe(0);
    expect(gaitFrame(gaitPhase(first, 5.5, 4))).toBe(2);
    expect(gaitPhase(first, 6, 4)).toBe(gaitPhase(next, 6, 4));
    expect(gaitFrame(gaitPhase(next, 6, 4.5))).toBe(6);
    expect(gaitPhase(next, 6, 5)).toBe(0);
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
