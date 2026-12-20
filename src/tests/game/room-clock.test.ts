import { expect, test } from "bun:test";
import { DISHES } from "../../domain/dishes";
import { encodeFelled, REGROW_SECONDS } from "../../domain/grove";
import { Zone } from "../../domain/map";
import { TICKS_PER_SECOND, valleyAtmosphere } from "../../domain/valley-events";
import { DishBoost, Grove, Inventory, Trail, Waypoint } from "../../game/schema";
import { reconnectFarm } from "./reconnect-farm";

test("a waypoint expires between clock updates while the last seat is held", async () => {
    const room = await reconnectFarm();
    try {
        const { server, player, step, holdAt } = room;
        player.chooseAppearance(0);
        player.ping(Zone.Willowbank);
        step(16);
        const [seat] = server.query([Waypoint]);
        const { until } = server.get(seat!, Waypoint)!;
        expect(until % TICKS_PER_SECOND).not.toBe(0);
        step(until - server.time.fixedTick - 1);
        expect(player.snapshot()!.waypoints).toEqual([{ slot: 0, zone: Zone.Willowbank }]);
        const resume = holdAt(until);
        expect(resume().waypoints).toEqual([]);
        expect(server.get(seat!, Waypoint)!.until).toBe(0);
    } finally { room.close(); }
});

test("a held seat loses its dish boost on the end tick", async () => {
    const room = await reconnectFarm();
    try {
        const { server, player, step, holdAt } = room;
        const [seat] = server.query([Inventory]);
        server.storage(Inventory).crops.set(seat!, DISHES[0].crops);
        player.chooseAppearance(0);
        player.cook(0);
        player.serveDish(0);
        step(16);
        const { endTick } = server.get(seat!, DishBoost)!;
        step(endTick - server.time.fixedTick - 1);
        expect(player.snapshot()!.dishBoost?.dish).toEqual(DISHES[0]);
        const resume = holdAt(endTick);
        expect(resume().dishBoost).toBeUndefined();
        expect(server.get(seat!, DishBoost)).toEqual({ kind: 0, endTick: 0 });
    } finally { room.close(); }
});

test("the first resume frame uses the current shared clock for trees and weather", async () => {
    const room = await reconnectFarm();
    try {
        const { server, player, step, holdAt } = room;
        const [plot] = server.query([Grove]);
        server.storage(Grove).t0.set(plot!, encodeFelled(Zone.Farm, 0, 0));
        player.chooseAppearance(0);
        const deadline = REGROW_SECONDS * TICKS_PER_SECOND;
        step(deadline - server.time.fixedTick - 1);
        expect(player.snapshot()!.felled).toHaveLength(1);
        expect(player.snapshot()!.atmosphere).toEqual(valleyAtmosphere(deadline - 1));
        const resume = holdAt(deadline);
        const snapshot = resume();
        expect(snapshot.felled).toEqual([]);
        expect(snapshot.atmosphere).toEqual(valleyAtmosphere(deadline));
        expect(server.get(plot!, Trail)!.clock).toBe(deadline);
    } finally { room.close(); }
});
