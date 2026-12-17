import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { slideAlongWall } from "../../client/net/step-sender";
import { type Tile, Zone } from "../../domain/map";
import { Ground } from "../../domain/terrain/ground";
import { districts, routeTo, valleyStep, type ValleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { farm } from "../../game/farm";
import { applyFarmIntent } from "../../game/handlers";
import { Action, Avatar, Inventory, MOVE_INTERVAL, MoveClock } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";

const open: ValleyAccess = { reed: true, ridge: true, ferryCreek: true, ferryRidge: true, briar: true, ember: true, light: true, wake: true };
/** No story route is open, so every straight step lands on its neighbor. */
const closed: ValleyAccess = Object.fromEntries(Object.keys(open).map((gate) => [gate, false])) as ValleyAccess;
const diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Every standing tile of every district, with each diagonal step the room accepts from it. */
function acceptedDiagonals(access: ValleyAccess) {
    const out: { from: ValleyPosition; dx: number; dz: number; to: ValleyPosition }[] = [];
    districts.forEach((region, zone) => {
        for (let z = 0; z < region.terrain.size; z++) {
            for (let x = 0; x < region.terrain.size; x++) {
                const from = { zone, x, z };
                for (const [dx, dz] of diagonals) {
                    const to = valleyStep(from, dx, dz, access);
                    if (to) out.push({ from, dx, dz, to });
                }
            }
        }
    });
    return out;
}

test("a diagonal step never cuts a corner, climbs, or takes a stair or a bridge", () => {
    // With every story route open, diagonals still keep to flat, open ground.
    for (const { from, to } of acceptedDiagonals(open)) {
        const level = districts[from.zone]!.tile(from.x, from.z)!.level;
        expect(districts[to.zone]!.tile(to.x, to.z)!.level).toBe(level);
    }
    const accepted = acceptedDiagonals(closed);
    expect(accepted.length).toBeGreaterThan(1000);
    for (const { from, dx, dz, to } of accepted) {
        const level = districts[from.zone]!.tile(from.x, from.z)!.level;
        // Both straight ways round are open and meet at the target.
        const ways: readonly (readonly [Tile, Tile])[] = [[[dx, 0], [0, dz]], [[0, dz], [dx, 0]]];
        for (const [first, second] of ways) {
            const side = valleyStep(from, ...first, closed);
            expect(side).toBeDefined();
            expect(side!.deck).toBeUndefined();
            expect(valleyStep(side!, ...second, closed)).toEqual(to);
        }
        const tile = districts[to.zone]!.tile(to.x, to.z)!;
        expect(tile.level).toBe(level);
        expect(tile.kind).not.toBe(Ground.Stairs);
    }
});

test("a blocked diagonal slides along the wall on its open straight part", () => {
    const region = districts[Zone.Farm]!;
    let checked = 0;
    for (let z = 0; z < region.terrain.size; z++) {
        for (let x = 0; x < region.terrain.size; x++) {
            const from = { zone: Zone.Farm, x, z };
            if (!valleyStep(from, 1, 0, open) || valleyStep(from, 0, 1, open)) continue;
            expect(valleyStep(from, 1, 1, open)).toBeUndefined();
            const step = { dx: 1, dz: 1, running: false, slide: [[0, 1], [1, 0]] as const };
            expect(slideAlongWall(from, step, open)).toEqual({ dx: 1, dz: 0, running: false });
            checked++;
        }
    }
    expect(checked).toBeGreaterThan(0);
});

test("routes cut across open meadow and still replay with the room's rules", () => {
    const from = { zone: Zone.Farm, x: 12, z: 12 }, to = { zone: Zone.Farm, x: 16, z: 16 };
    const route = routeTo(from, to, open)!;
    expect(route).toEqual(Array(4).fill([1, 1]));
    expect(route.reduce((at, [dx, dz]) => valleyStep(at, dx, dz, open)!, from as ValleyPosition)).toEqual(to);
});

test("the room accepts one-tile diagonals and makes them wait in proportion", async () => {
    expect(validateFarmIntent({ kind: "operation", values: [Action.Move, 1, -1] })).toBe(true);
    expect(validateFarmIntent({ kind: "operation", values: [Action.Run, -1, 1] })).toBe(true);
    expect(validateFarmIntent({ kind: "operation", values: [Action.Move, 2, 1] })).toBe(false);
    expect(validateFarmIntent({ kind: "operation", values: [Action.Move, 0, 0] })).toBe(false);
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    try {
        const world = app.world;
        farm.onCreate?.(world);
        const seat = world.create();
        const transport: Connection = { send() {}, close() {}, receive: () => [] };
        farm.onJoin?.(world, seat, transport, 1 as ClientId);
        world.storage(Inventory).selected.set(seat, 1);
        const avatar = world.storage(Avatar);
        avatar.zone.set(seat, Zone.Farm);
        avatar.x.set(seat, 12);
        avatar.z.set(seat, 12);
        world.storage(MoveClock).nextTick.set(seat, 0);
        applyFarmIntent(world, seat, 100, [{ tick: 100, values: [Action.Move, 1, 1] }]);
        expect([avatar.x.get(seat), avatar.z.get(seat)]).toEqual([13, 13]);
        expect(world.storage(MoveClock).nextTick.get(seat)).toBe(100 + Math.round(MOVE_INTERVAL * Math.SQRT2));
    } finally {
        app.dispose();
    }
});
