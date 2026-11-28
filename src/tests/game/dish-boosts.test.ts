import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local, type ClientId, type Connection } from "@dylanebert/shallot/multiplayer";
import { dishCount, DISHES, TART, tartCrowns } from "../../domain/dishes";
import { FORAGE_SPOTS } from "../../domain/map";
import { Result, TrainingAction, trainingDefaults } from "../../domain/progression";
import { addPacked } from "../../domain/valley-items";
import { farm, FarmSession } from "../../game/farm";
import { Action, Avatar, CreatureTraining, DishBoost, ForageState, Inventory, Plot } from "../../game/schema";

const transport: Connection = { send() {}, close() {}, receive: () => [] };
const servedAt = 105;

test.each([
    { index: TART, effect: "plain catch", baseline: Result.Active, boosted: Result.Won, action: [TrainingAction.Catch], stamina: 17 },
    { index: TART, effect: "catch with a crafted charm", baseline: Result.Active, boosted: Result.Won, action: [TrainingAction.CatchCharm, 0], stamina: 18 },
    { index: 1, effect: "training XP", baseline: 10, boosted: 10 + DISHES[1].strength, action: [TrainingAction.Strike], stamina: 18 },
    { index: 2, effect: "forage yield", baseline: 1, boosted: 1 + DISHES[2].strength, action: [Action.Forage], stamina: 0 },
])("$effect differs only before the served dish's end tick", async ({ index, baseline, boosted, action, stamina }) => {
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    try {
        const { world } = app;
        farm.onCreate?.(world);
        const [plot] = world.query([Plot]);
        const seat = world.create();
        farm.onJoin?.(world, seat, transport, 1 as ClientId);
        let id = 0;
        const act = (tick: number, ...values: number[]) => {
            const record = { kind: "operation" as const, id: ++id, tick, values };
            expect(farm.validateIntent(world, seat, record)).toBe(true);
            farm.applyIntent(world, seat, tick, [record]);
        };
        function outcome(tick: number) {
            if (action[0] === Action.Forage) {
                const { zone, tile: [x, z] } = FORAGE_SPOTS[0];
                world.add(seat, Avatar, { zone, x, z });
                world.storage(ForageState).collected.set(plot!, 0);
                world.storage(Inventory).foraged.set(seat, 0);
                act(tick, ...action);
                expect(world.get(plot!, ForageState)!.collected).toBe(1); // Extra yield, not extra shared claims.
                return world.get(seat, Inventory)!.foraged;
            }
            // Mosskip's full stamina gives 27% base odds; our two catch fixtures roll 40 and 53.
            world.add(seat, CreatureTraining, {
                ...trainingDefaults, owned: 1, result: Result.Active, stamina,
                rivalStamina: action[0] === TrainingAction.Strike ? 1 : 17,
            });
            world.storage(Inventory).charmBag.set(seat, addPacked(0, 0, 1));
            act(tick, ...action);
            const training = world.get(seat, CreatureTraining)!;
            if (action[0] === TrainingAction.Strike) {
                expect(training.result).toBe(Result.Won);
                expect(training.mossXp).toBe(training.rewardXp);
                return training.rewardXp;
            }
            if (action[0] === TrainingAction.CatchCharm) expect(world.get(seat, Inventory)!.charmBag).toBe(0);
            return training.result;
        }
        expect([outcome(servedAt - 2), outcome(servedAt - 1)]).toEqual([baseline, baseline]);
        world.add(seat, CreatureTraining, trainingDefaults);
        const dish = DISHES[index]!;
        world.storage(Inventory).crops.set(seat, dish.crops);
        act(servedAt, Action.ServeDish, index); // No cooked dish: no boost.
        expect(world.get(seat, DishBoost)).toEqual({ kind: 0, endTick: 0 });
        act(servedAt, Action.Cook, index);
        expect(dishCount(world.get(seat, Inventory)!, index)).toBe(1);
        expect(world.get(seat, Inventory)!.crops).toBe(0);
        act(servedAt, Action.ServeDish, index);
        expect(dishCount(world.get(seat, Inventory)!, index)).toBe(0);
        const endTick = servedAt + dish.duration;
        expect(world.get(seat, DishBoost)).toEqual({ kind: dish.kind, endTick });
        expect(outcome(endTick - 1)).toBe(boosted);
        expect(outcome(endTick)).toBe(baseline);
    } finally {
        app.dispose();
    }
});

test("an old profile loads its tart, and only the serving guest receives its timed boost", async () => {
    const host = await local(farm, { rooms: true, seed: 31, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const owner = await host.join(room.code, room.creator);
    const guest = await host.join(room.code);
    const apps = await Promise.all([owner, guest].map(({ plugin }) => createApp({ defaults: false, plugins: [plugin] })));
    try {
        function advance(steps = 16) {
            for (let i = 0; i < steps; i++) {
                host.pump(Time.FIXED_DT);
                for (const { world } of apps) {
                    world.step(Time.FIXED_DT);
                    world.resource(FarmSession).client?.update();
                }
            }
        }
        advance();
        const [first, second] = apps.map(({ world }) => world.resource(FarmSession).client!);
        // Pre-dish-bag profile, with the optional gathered goods already present.
        const legacy = Array<number>(25).fill(0);
        legacy[1] = 1;
        second!.loadProfile(legacy);
        advance();
        expect(second!.snapshot()).toMatchObject({ dishes: 1, dishBag: 0 });
        expect(second!.snapshot()!.dishBoost).toBeUndefined();
        second!.serveDish(TART);
        advance();
        const initial = second!.snapshot()!;
        expect(initial).toMatchObject({ dishes: 0, dishCrowns: tartCrowns(0), dishBoost: { dish: DISHES[TART] } });
        expect(first!.snapshot()!.dishBoost).toBeUndefined();
        expect(first!.snapshot()!.dishCrowns).toBe(0);
        expect(Array.from(apps[0]!.world.query([DishBoost]))).toHaveLength(1);
        advance(120);
        expect(second!.snapshot()!.dishBoost!.remainingTicks).toBeLessThan(initial.dishBoost!.remainingTicks);
        advance(DISHES[TART].duration);
        expect(second!.snapshot()!.dishBoost).toBeUndefined();
    } finally {
        for (const app of apps) app.dispose();
        host.dispose();
    }
});
