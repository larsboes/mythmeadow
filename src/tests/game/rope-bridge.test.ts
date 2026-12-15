import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { districts, routeTo, valleyStep, type ValleyAccess } from "../../domain/valley-map";
import { Zone } from "../../domain/zone";
import { farm } from "../../game/farm";
import { applyFarmIntent } from "../../game/handlers";
import { Action, Avatar, Inventory, MoveClock } from "../../game/schema";

const transport: Connection = { send() {}, close() {}, receive: () => [] };
const open: ValleyAccess = { reed: true, ridge: true, ferryCreek: true, ferryRidge: true, briar: true, ember: true, light: true, wake: true };
const ridge = Zone.SuncrestRidge;
const [bridge] = districts[ridge]!.spans;

test("Suncrest Ridge's rope bridge carries the trail over a gorge that stays walkable below", () => {
    expect(bridge).toEqual({ axis: "z", line: 14, from: 8, to: 14, level: 3 });
    const north = { zone: ridge, x: 14, z: 8 };
    let at = valleyStep(north, 0, 1, open);
    expect(at).toEqual({ zone: ridge, x: 14, z: 9, deck: 1 });
    expect(valleyStep(at!, 1, 0, open)).toBeUndefined();
    for (let z = 10; z <= 13; z++) at = valleyStep(at!, 0, 1, open);
    expect(at).toEqual({ zone: ridge, x: 14, z: 13, deck: 1 });
    const across = valleyStep(at!, 0, 1, open);
    expect(across).toEqual({ zone: ridge, x: 14, z: 14 });
    // The floor walker passes under the deck from west to east.
    const floor = { zone: ridge, x: 13, z: 10 };
    expect(valleyStep(floor, 1, 0, open)).toEqual({ zone: ridge, x: 14, z: 10 });
    // The trail route takes the bridge, and the floor is reachable from the basin.
    expect(routeTo(north, across!, open)).toEqual(Array(6).fill([0, 1]));
    expect(routeTo({ zone: ridge, x: 18, z: 20 }, { zone: ridge, x: 14, z: 10 }, open)).toBeDefined();
});

test("two players share a tile on different layers", async () => {
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    try {
        const world = app.world;
        farm.onCreate?.(world);
        const seats = [world.create(), world.create()];
        seats.forEach((seat, i) => {
            farm.onJoin?.(world, seat, transport, (i + 1) as ClientId);
            world.storage(Inventory).selected.set(seat, 1);
        });
        const avatar = world.storage(Avatar);
        const place = (seat: number, x: number, z: number) => {
            avatar.zone.set(seat, ridge);
            avatar.x.set(seat, x);
            avatar.z.set(seat, z);
        };
        const step = (seat: number, dx: number, dz: number) => {
            world.storage(MoveClock).nextTick.set(seat, 0);
            applyFarmIntent(world, seat, 0, [{ tick: 0, values: [Action.Move, dx, dz] }]);
            const { x, z, deck } = world.get(seat, Avatar)!;
            return { x, z, deck };
        };
        const [walker, floor] = seats as [number, number];
        place(walker, 14, 8);
        place(floor, 13, 9);
        expect(step(walker, 0, 1)).toEqual({ x: 14, z: 9, deck: 1 });
        expect(step(floor, 1, 0)).toEqual({ x: 14, z: 9, deck: 0 });
        // Neither leaves by the other's layer: the deck walker cannot step off sideways, the floor walker cannot climb the rim.
        expect(step(walker, 1, 0)).toEqual({ x: 14, z: 9, deck: 1 });
        expect(step(floor, 0, -1)).toEqual({ x: 14, z: 9, deck: 0 });
        for (let z = 10; z <= 13; z++) expect(step(walker, 0, 1)).toEqual({ x: 14, z, deck: 1 });
        expect(step(walker, 0, 1)).toEqual({ x: 14, z: 14, deck: 0 });
    } finally {
        app.dispose();
    }
});
