import { expect, test } from "bun:test";
import { FARM_GATE, Zone } from "../../domain/map";
import { predictStep, previewResolved } from "../../client/net/movement-preview";

const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false };
const from = { zone: Zone.Farm, x: 3, z: 4 };

test("only valid same-district steps get a local preview", () => {
    expect(predictStep(from, 0, 1, true, access)).toMatchObject({
        from, to: { zone: Zone.Farm, x: 3, z: 5 }, running: true,
    });
    expect(predictStep({ zone: Zone.Farm, x: 0, z: 0 }, -1, 0, false, access)).toBeUndefined();
    expect(predictStep({ zone: Zone.Farm, x: FARM_GATE[0], z: FARM_GATE[1] }, 0, 1, false, access)).toBeUndefined();
});

test("a preview ends on confirmation, correction, timeout, or connection replacement", () => {
    const step = predictStep(from, 0, 1, false, access)!;
    let connectionCurrent = true;
    const pending = { ...step, expiresAt: 220, connectionCurrent: () => connectionCurrent };
    expect(previewResolved(pending, from, 100)).toBe(false);
    expect(previewResolved(pending, step.to, 100)).toBe(true);
    expect(previewResolved(pending, { ...from, x: 4 }, 100)).toBe(true);
    expect(previewResolved(pending, from, 220)).toBe(true);
    connectionCurrent = false;
    expect(previewResolved(pending, from, 100)).toBe(true);
});
