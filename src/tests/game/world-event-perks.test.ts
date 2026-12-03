import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import type { ClientId, Connection } from "@dylanebert/shallot/multiplayer";
import { GARDEN_PLOTS, Zone } from "../../domain/map";
import { TRAINING_XP_CAP } from "../../domain/creature-roster";
import { Result, TrainingAction, xpFor } from "../../domain/progression";
import { VALLEY_WORLD_EVENTS, WORLD_EVENT_THRESHOLD, type PathKey } from "../../domain/valley-events";
import { biomeSeed, getPacked } from "../../domain/valley-items";
import { readTraining, writeRoster } from "../../game/creature-state";
import { farm } from "../../game/farm";
import { applyFarmIntent } from "../../game/handlers";
import { Action, Avatar, Bonds, CreatureTraining, GardenPlots, Inventory, PlayerStats, Plot } from "../../game/schema";

const transport: Connection = { send() {}, close() {}, receive: () => [] };

async function room() {
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    const world = app.world;
    farm.onCreate?.(world);
    const [plot] = world.query([Plot]);
    const seat = world.create();
    farm.onJoin?.(world, seat, transport, 1 as ClientId);
    world.storage(Inventory).selected.set(seat, 1);
    const act = (...values: number[]) => applyFarmIntent(world, seat, 0, [{ tick: 0, values }]);
    const reach = (path: PathKey) => world.storage(PlayerStats)[path].set(seat, WORLD_EVENT_THRESHOLD);
    return { app, world, plot: plot!, seat, act, reach };
}

test("the Steward event adds its bonus crop to a garden harvest", async () => {
    for (const started of [false, true]) {
        const { app, world, plot, seat, act, reach } = await room();
        try {
            const [x, z] = GARDEN_PLOTS[0]!;
            world.storage(Avatar).x.set(seat, x);
            world.storage(Avatar).z.set(seat, z);
            world.storage(GardenPlots).p0.set(plot, 13);
            if (started) reach("steward");
            act(Action.HarvestPlot, 0);
            expect(world.get(seat, Inventory)!.crops).toBe(1 + (started ? VALLEY_WORLD_EVENTS.steward.bonus : 0));
        } finally {
            app.dispose();
        }
    }
});

test("the Tactician event adds victory XP to the companion and the displayed reward, up to the cap", async () => {
    const baseReward = 10; // A practice victory against rank-one Mosskip.
    const bonus = VALLEY_WORLD_EVENTS.tactician.bonus;
    for (const [started, xp, reward] of [
        [false, 0, baseReward],
        [true, 0, baseReward + bonus],
        [true, TRAINING_XP_CAP - baseReward - 1, baseReward + 1],
    ] as const) {
        const { app, world, seat, act, reach } = await room();
        try {
            const training = world.storage(CreatureTraining);
            writeRoster(world, seat, { activeSlot: 0, entries: [{ species: 0, xp, shiny: false }] });
            training.result.set(seat, Result.Active);
            training.stamina.set(seat, 18);
            training.rivalStamina.set(seat, 1);
            if (started) reach("tactician");
            act(TrainingAction.Strike);
            const after = readTraining(world, seat);
            expect(after.result).toBe(Result.Won);
            expect(xpFor(after)).toBe(xp + reward);
            expect(after.rewardXp).toBe(reward);
        } finally {
            app.dispose();
        }
    }
});

test("the Explorer event adds wild seeds only for the player who unlocked it", async () => {
    const { app, world, seat, reach } = await room();
    try {
        const guest = world.create();
        farm.onJoin?.(world, guest, transport, 2 as ClientId);
        world.storage(Inventory).selected.set(guest, 1);
        reach("explorer");
        const position = world.storage(Avatar);
        const seed = biomeSeed(Zone.Farm);
        for (const player of [seat, guest]) {
            // A Home Farm wild plant, away from one-time forage spots.
            position.x.set(player, 0);
            position.z.set(player, 6);
            applyFarmIntent(world, player, 0, [{ tick: 0, values: [Action.Forage] }]);
        }
        expect(getPacked(world.get(seat, Inventory)!.seedBag, seed)).toBe(1 + VALLEY_WORLD_EVENTS.explorer.bonus);
        expect(getPacked(world.get(guest, Inventory)!.seedBag, seed)).toBe(1);
    } finally {
        app.dispose();
    }
});

test("the Patron event adds its bonus bond to a villager gift", async () => {
    for (const started of [false, true]) {
        const { app, world, seat, act, reach } = await room();
        try {
            world.storage(Inventory).crops.set(seat, 1);
            if (started) reach("patron");
            act(Action.GiftNpc, 0);
            expect(world.get(seat, Bonds)!.iona).toBe(15 + (started ? VALLEY_WORLD_EVENTS.patron.bonus : 0));
        } finally {
            app.dispose();
        }
    }
});
