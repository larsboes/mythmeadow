import { expect } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time, type World } from "@dylanebert/shallot/ecs";
import { local } from "@dylanebert/shallot/multiplayer";
import { farm, FarmSession } from "../../game/farm";

/** Hold the only seat across one fixed tick and deliver the resume frame before the next tick. */
export async function reconnectFarm() {
    let server!: World;
    const host = await local({ ...farm, onCreate(world) {
        server = world;
        farm.onCreate?.(world);
    } }, { rooms: true, seed: 31, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const seat = await host.join(room.code, room.creator);
    const app = await createApp({ defaults: false, plugins: [seat.plugin] });
    const step = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
            host.pump(Time.FIXED_DT);
            app.world.step(Time.FIXED_DT);
            app.world.resource(FarmSession).client!.update();
        }
    };
    step(16);
    const player = app.world.resource(FarmSession).client!;
    function holdAt(deadline: number) {
        expect(server.time.fixedTick).toBe(deadline - 1);
        const beforeCut = player.snapshot()!;
        seat.cut();
        host.pump(Time.FIXED_DT);
        expect(server.time.fixedTick).toBe(deadline);
        return () => {
            expect(seat.resume()).toBe(true);
            host.pump(0);
            app.world.step(Time.FIXED_DT);
            player.update();
            const snapshot = player.snapshot()!;
            expect(snapshot).not.toBe(beforeCut);
            expect(snapshot.selected).toBe(true);
            expect(server.time.fixedTick).toBe(deadline);
            return snapshot;
        };
    }
    return { server, player, step, holdAt, close() { app.dispose(); host.dispose(); } };
}
