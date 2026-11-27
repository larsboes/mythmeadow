import { expect, test } from "bun:test";
import { gaitFrame, gaitPhase, strideAt } from "../../client/render/avatar/avatar-gait";

test("gait samples follow rendered distance and continue through prediction, confirmation, and a turn", () => {
    const first = { lead: false, fromX: 5, fromZ: 4, x: 6, z: 4 };
    const next = { lead: true, fromX: 6, fromZ: 4, x: 6, z: 5 };
    expect(gaitFrame(gaitPhase(first, 5, 4))).toBe(0);
    expect(gaitFrame(gaitPhase(first, 5.5, 4))).toBe(2);
    expect(gaitPhase(first, 6, 4)).toBe(gaitPhase(next, 6, 4));
    expect(gaitFrame(gaitPhase(next, 6, 4.5))).toBe(6);
    expect(gaitPhase(next, 6, 5)).toBe(0);
});

test("passing separates planted and swing legs, and running has a longer reach", () => {
    const planted = strideAt(.25, -1, false);
    const swing = strideAt(.25, 1, false);
    expect(swing.lift).toBeGreaterThan(planted.lift);
    expect(swing.knee).toBeLessThan(planted.knee);
    expect(strideAt(0, -1, true).pitch).toBeLessThan(strideAt(0, -1, false).pitch);
    expect(strideAt(0, -1, false).pitch).toBe(strideAt(.5, 1, false).pitch);
});
