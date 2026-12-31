import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { openRoom, worldSave } from "./checkpoint-fixture";
import { steppedFarm } from "./stepped-farm";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { addCreature, emptyRoster } from "../../domain/creature-roster";
import { dishCount, dishServingCrowns, DISHES } from "../../domain/dishes";
import { FORAGE_SPOTS } from "../../domain/map";
import { personalBaseLength } from "../../domain/personal-save";
import { battleDefaults, Result, TrainingAction, xpFor } from "../../domain/progression";
import { addPacked } from "../../domain/valley-items";
import { readRoster, readTraining, writeRoster } from "../../game/creature-state";
import { farm } from "../../game/farm";
import { Action, Avatar, Bonds, CreatureTraining, DishBoost, ForageState, Inventory, PlayerStats, Plot } from "../../game/schema";

const transport: Connection = { send() {}, close() {}, receive: () => [] };
const servedAt = 105;

async function createDishRoom() {
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    const { world } = app;
    farm.onCreate?.(world);
    const [plot] = world.query([Plot]);
    const seat = world.create();
    farm.onJoin?.(world, seat, transport, 1 as ClientId);
    world.storage(Inventory).selected.set(seat, 1);
    let id = 0;
    function act(tick: number, ...values: number[]) {
        const record = { kind: "operation" as const, id: ++id, tick, values };
        expect(farm.validateIntent(world, seat, record)).toBe(true);
        farm.applyIntent(world, seat, tick, [record]);
    }
    return { app, world, plot: plot!, seat, act };
}

test.each([
    { index: 0, effect: "plain catch", baseline: Result.Active, boosted: Result.Won, action: [TrainingAction.Catch], stamina: 17 },
    { index: 0, effect: "catch with a crafted charm", baseline: Result.Active, boosted: Result.Won, action: [TrainingAction.CatchCharm, 0], stamina: 18 },
    { index: 1, effect: "training XP", baseline: 10, boosted: 10 + DISHES[1].strength, action: [TrainingAction.Strike], stamina: 18 },
    { index: 2, effect: "forage yield", baseline: 1, boosted: 1 + DISHES[2].strength, action: [Action.Forage], stamina: 0 },
])("$effect differs only before the served dish's end tick", async ({ index, baseline, boosted, action, stamina }) => {
    const { app, world, plot, seat, act } = await createDishRoom();
    try {
        function outcome(tick: number) {
            if (action[0] === Action.Forage) {
                const { zone, tile: [x, z] } = FORAGE_SPOTS[0];
                world.add(seat, Avatar, { zone, x, z });
                world.storage(ForageState).collected.set(plot, 0);
                world.storage(Inventory).foraged.set(seat, 0);
                act(tick, ...action);
                expect(world.get(plot, ForageState)!.collected).toBe(1); // Extra yield, not extra shared claims.
                return world.get(seat, Inventory)!.foraged;
            }
            // Mosskip's full stamina gives 27% base odds; our two catch fixtures roll 40 and 53.
            writeRoster(world, seat, addCreature(emptyRoster, 0, false)!);
            world.add(seat, CreatureTraining, {
                ...battleDefaults, result: Result.Active, stamina,
                rivalStamina: action[0] === TrainingAction.Strike ? 1 : 17,
            });
            world.storage(Inventory).charmBag.set(seat, addPacked(0, 0, 1));
            act(tick, ...action);
            const training = readTraining(world, seat);
            if (action[0] === TrainingAction.Strike) {
                expect(training.result).toBe(Result.Won);
                expect(xpFor(training)).toBe(training.rewardXp);
                return training.rewardXp;
            }
            if (action[0] === TrainingAction.CatchCharm) expect(world.get(seat, Inventory)!.charmBag).toBe(0);
            return training.result;
        }
        expect([outcome(servedAt - 2), outcome(servedAt - 1)]).toEqual([baseline, baseline]);
        world.add(seat, CreatureTraining, battleDefaults);
        const dish = DISHES[index]!;
        world.storage(Inventory).crops.set(seat, dish.crops);
        act(servedAt, Action.ServeDish, index); // No cooked dish: no boost.
        expect(world.get(seat, DishBoost)).toEqual({ kind: 0, endTick: 0 });
        act(servedAt, Action.Cook, index);
        expect(dishCount(world.get(seat, Inventory)!.dishBag, index)).toBe(1);
        expect(world.get(seat, Inventory)!.crops).toBe(0);
        act(servedAt, Action.ServeDish, index);
        expect(dishCount(world.get(seat, Inventory)!.dishBag, index)).toBe(0);
        const endTick = servedAt + dish.duration;
        expect(world.get(seat, DishBoost)).toEqual({ kind: dish.kind, endTick });
        expect(outcome(endTick - 1)).toBe(boosted);
        expect(outcome(endTick)).toBe(baseline);
    } finally {
        app.dispose();
    }
});

test("cooking preserves chowder XP and tea bond perks without starting a boost", async () => {
    const { app, world, seat, act } = await createDishRoom();
    try {
        const [, chowder, tea] = DISHES;
        world.storage(Inventory).crops.set(seat, 2 * chowder.crops + 2 * tea.crops);
        act(servedAt, Action.Cook, 1);
        expect(readRoster(world, seat)).toEqual(emptyRoster);
        expect(world.get(seat, PlayerStats)!.tactician).toBe(0);

        writeRoster(world, seat, { activeSlot: 1, entries: [
            { species: 0, xp: 0, shiny: false }, { species: 1, xp: 4, shiny: false },
        ] });
        act(servedAt, Action.Cook, 1);
        expect(readRoster(world, seat).entries.map(({ xp }) => xp)).toEqual([0, 24]);
        expect(world.get(seat, PlayerStats)!.tactician).toBe(chowder.cookReward[1]);

        world.add(seat, Bonds, { partner: 2, ellis: 60 });
        act(servedAt, Action.Cook, 2);
        expect(world.get(seat, Bonds)).toMatchObject({ ellis: 75, iona: 0 });
        world.storage(Bonds).partner.set(seat, 0);
        act(servedAt, Action.Cook, 2);
        expect(world.get(seat, Bonds)).toMatchObject({ ellis: 75, iona: 15 });
        const inventory = world.get(seat, Inventory)!;
        expect([dishCount(inventory.dishBag, 1), dishCount(inventory.dishBag, 2)]).toEqual([2, 2]);
        expect(inventory.crops).toBe(0);
        expect(world.get(seat, DishBoost)).toEqual({ kind: 0, endTick: 0 });
    } finally {
        app.dispose();
    }
});

test("an old profile loads its tart, and only the serving guest receives its timed boost", async () => {
    const session = await steppedFarm(31);
    try {
        const { players: [first, second], advance } = session;
        // Pre-dish-bag profile, with the optional gathered goods already present.
        const legacy = Array<number>(25).fill(0);
        legacy[1] = 1;
        second!.loadProfile(legacy);
        first!.chooseAppearance(0);
        second!.chooseAppearance(1);
        await advance();
        expect(second!.snapshot()!.dishBag).toBe(addPacked(0, 0, 1));
        expect(second!.snapshot()!.dishBoost).toBeUndefined();
        second!.serveDish(0);
        await advance();
        const initial = second!.snapshot()!;
        const tart = DISHES[0];
        expect(initial).toMatchObject({ dishBag: 0, dishCrowns: dishServingCrowns(tart, 0), dishBoost: { dish: tart } });
        expect(first!.snapshot()!.dishBoost).toBeUndefined();
        expect(first!.snapshot()!.dishCrowns).toBe(0);
        expect(Array.from(session.worlds[0]!.query([DishBoost]))).toHaveLength(1);
        await advance(120);
        expect(second!.snapshot()!.dishBoost!.remainingTicks).toBeLessThan(initial.dishBoost!.remainingTicks);
        await advance(tart.duration);
        expect(second!.snapshot()!.dishBoost).toBeUndefined();
    } finally {
        await session.dispose();
    }
});

test("legacy and newly cooked dishes survive Continue but an active boost does not", async () => {
    const [tart, chowder] = DISHES;
    const legacy = Array<number>(personalBaseLength).fill(0);
    legacy[0] = 2 * chowder.crops;
    legacy[1] = 3;
    const profile: SavedProfile = {};
    const counts = (bag: number) => [dishCount(bag, 0), dishCount(bag, 1)];
    let saved: unknown;
    const room = await openRoom(worldSave, true);
    try {
        const { player, tick } = room;
        const snap = () => player().snapshot()!;
        tick();
        player().loadProfile(legacy);
        player().chooseAppearance(0);
        tick();
        expect(snap().crops).toBe(legacy[0]);
        expect(counts(snap().dishBag)).toEqual([3, 0]);
        for (const cooked of [1, 2]) {
            player().cook(1);
            tick();
            expect(counts(snap().dishBag)).toEqual([3, cooked]);
        }
        expect(snap().crops).toBe(0);
        player().serveDish(1);
        tick();
        expect(counts(snap().dishBag)).toEqual([3, 1]);
        expect(snap().dishBoost?.dish.name).toBe(chowder.name);
        createProgressSaver("homestead", profile, () => {}, () => {})(snap(), room.position());
        saved = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    const later = await openRoom(saved, true);
    try {
        later.tick();
        later.player().loadProfile(profile.personal!);
        later.player().chooseAppearance(0);
        later.tick();
        const snapshot = later.player().snapshot()!;
        expect(counts(snapshot.dishBag)).toEqual([3, 1]);
        expect(snapshot.dishBoost).toBeUndefined();
        // A saved tart still serves after Continue.
        later.player().serveDish(0);
        later.tick();
        expect(counts(later.player().snapshot()!.dishBag)).toEqual([2, 1]);
        expect(later.player().snapshot()!.dishBoost?.dish.name).toBe(tart.name);
    } finally { later.close(); }
});
