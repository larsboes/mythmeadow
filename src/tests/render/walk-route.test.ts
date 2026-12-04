import { expect, mock, test } from "bun:test";
import { createWalkRoute } from "../../client/net/walk-route";
import { FARM_GATE, Zone } from "../../domain/map";
import { routeTo, type ValleyAccess } from "../../domain/valley-map";

const locked: ValleyAccess = { reed: false, ridge: false, briar: false, ember: false, light: false, wake: false, ferryCreek: false, ferryRidge: false };
const farmGate = { zone: Zone.Farm, x: FARM_GATE[0], z: FARM_GATE[1] };
const trailGate = { zone: Zone.Willowbank, x: 6, z: 0 };
const target = { ...trailGate, z: 2 };

test("one plan advances only on confirmed tiles across a district boundary", () => {
    const find = mock(routeTo);
    const route = createWalkRoute(find);
    const first = route.next(farmGate, target, locked, 0);
    if (!first || first === "unreachable") throw new Error("Expected a cross-district step");
    expect(first).toEqual({ direction: [0, 1], to: trailGate });
    route.sent(first, 0, () => false);
    expect(route.next(farmGate, target, locked, 350)).toBeUndefined();
    const second = route.next(trailGate, target, locked, 400);
    if (!second || second === "unreachable") throw new Error("Expected a trail step");
    route.sent(second, 400, () => false);
    expect(route.next(second.to, target, locked, 560)).toEqual({ direction: [0, 1], to: target });
    expect(find).toHaveBeenCalledTimes(1);
});

test("stale confirmations, unexpected positions and access changes invalidate the plan", () => {
    const find = mock(routeTo);
    const route = createWalkRoute(find);
    const step = route.next(farmGate, target, locked, 0);
    if (!step || step === "unreachable") throw new Error("Expected a cross-district step");
    route.sent(step, 0, () => false);
    expect(route.next(farmGate, target, locked, 500)).toEqual(step);
    expect(find).toHaveBeenCalledTimes(2);
    route.sent(step, 500, () => false);
    const unexpected = { ...farmGate, z: farmGate.z - 1 };
    expect(route.next(unexpected, target, locked, 670)).toEqual({ direction: [0, 1], to: farmGate });
    expect(find).toHaveBeenCalledTimes(3);
    route.next(unexpected, target, { ...locked, light: true }, 680);
    expect(find).toHaveBeenCalledTimes(4);
    route.clear();
    route.next(unexpected, target, locked, 700);
    expect(find).toHaveBeenCalledTimes(5);
});

test("a confirmed cooldown refusal releases the same route step without replanning", () => {
    const find = mock(routeTo);
    const route = createWalkRoute(find);
    const step = route.next(farmGate, target, locked, 0);
    if (!step || step === "unreachable") throw new Error("Expected a cross-district step");
    let rejected = false;
    route.sent(step, 0, () => rejected);
    expect(route.next(farmGate, target, locked, 155)).toBeUndefined();
    rejected = true;
    expect(route.next(farmGate, target, locked, 156)).toEqual(step);
    expect(find).toHaveBeenCalledTimes(1);
});
