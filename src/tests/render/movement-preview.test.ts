import { expect, test } from "bun:test";
import { FARM_GATE, Zone } from "../../domain/map";
import { CROSSING } from "../../domain/story";
import { TRAIL_GATE } from "../../domain/regions/willowbank";
import { predictStep, previewResolved } from "../../client/net/movement-preview";

const access = { reed: false, ridge: false, ferryCreek: false, ferryRidge: false, briar: false, ember: false, light: false, wake: false };
const from = { zone: Zone.Farm, x: 3, z: 4 };

test("valid adjacent steps get a local preview, including both directions across a seam", () => {
    expect(predictStep(from, 0, 1, true, access)).toMatchObject({
        from, to: { zone: Zone.Farm, x: 3, z: 5 }, running: true,
    });
    expect(predictStep({ zone: Zone.Farm, x: 0, z: 0 }, -1, 0, false, access)).toBeUndefined();
    const farm = { zone: Zone.Farm, x: FARM_GATE[0], z: FARM_GATE[1] };
    const willowbank = { zone: Zone.Willowbank, x: TRAIL_GATE[0], z: TRAIL_GATE[1] };
    expect(predictStep(farm, 0, 1, false, access)?.to).toEqual(willowbank);
    expect(predictStep(willowbank, 0, -1, false, access)?.to).toEqual(farm);
});

test("an unlocked story shortcut that jumps across the world is not predicted", () => {
    const reedFord = { zone: Zone.Farm, x: CROSSING[0], z: CROSSING[1] };
    expect(predictStep(reedFord, 1, 0, false, { ...access, reed: true })).toBeUndefined();
});

test("a preview ends on confirmation, correction, timeout, or connection replacement", () => {
    const step = predictStep(from, 0, 1, false, access)!;
    let connectionCurrent = true;
    let cooldownRejected = false;
    const request = { connectionCurrent: () => connectionCurrent, cooldownRejected: () => cooldownRejected };
    const pending = { ...step, expiresAt: 220, request };
    expect(previewResolved(pending, from, 100)).toBeUndefined();
    expect(previewResolved(pending, step.to, 100)).toBe("confirmed");
    expect(previewResolved(pending, { ...from, x: 4 }, 100)).toBe("confirmed");
    expect(previewResolved(pending, from, 220)).toBe("expired");
    cooldownRejected = true;
    expect(previewResolved(pending, from, 110)).toBe("cooldown");
    expect(previewResolved(pending, undefined, 100)).toBe("reset");
    connectionCurrent = false;
    expect(previewResolved(pending, from, 100)).toBe("reset");
});
