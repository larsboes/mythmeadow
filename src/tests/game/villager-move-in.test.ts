import { expect, test } from "bun:test";
import { createApp } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { local, type ClientId, type Connection } from "@dylanebert/shallot/multiplayer";
import { townRows } from "../../client/views/town-rows";
import { TOWN_BUILDINGS } from "../../domain/map";
import { farm, FarmSession } from "../../game/farm";
import { applyFarmIntent } from "../../game/handlers";
import { readHomestead } from "../../game/homestead";
import { Action, Avatar, Inventory, MoveIn, Plot, Story, TownState, type FarmClient } from "../../game/schema";
import { personalFixture } from "../fixtures/personal";
import { openRoom, worldSave } from "./checkpoint-fixture";

const transport: Connection = { send() {}, close() {}, receive: () => [] };
const cottage = TOWN_BUILDINGS.findIndex(building => "moveIn" in building);

async function room() {
    const app = await createApp({ defaults: false, plugins: [...farm.plugins] });
    const world = app.world;
    farm.onCreate?.(world);
    const [owner, guest] = [world.create(), world.create()] as [number, number];
    [owner, guest].forEach((seat, i) => {
        farm.onJoin?.(world, seat, transport, (i + 1) as ClientId);
        world.storage(Inventory).selected.set(seat, 1);
        world.storage(Inventory).wood.set(seat, 10);
    });
    const [plot] = world.query([Plot, Story]) as [number];
    const send = (seat: number, ...values: number[]) => applyFarmIntent(world, seat, 0, [{ tick: 0, values }]);
    const state = () => ({ built: world.get(plot, TownState)!.cottage, proposer: world.get(plot, MoveIn)!.proposer });
    return { app, world, owner, guest, plot, send, state };
}

test("a guest proposes the villager move-in and only the farm owner confirms it", async () => {
    const { app, world, owner, guest, plot, send, state } = await room();
    try {
        expect(world.get(owner, Avatar)!.slot).toBe(0);
        expect(cottage).toBeGreaterThanOrEqual(0);

        send(guest, Action.BuildTown, cottage);
        expect(state()).toEqual({ built: 0, proposer: world.get(guest, Avatar)!.slot + 1 });
        expect(world.get(guest, Inventory)!.wood).toBe(10);

        // The guest cannot confirm or decline their own proposal.
        send(guest, Action.BuildTown, cottage);
        send(guest, Action.DeclineMoveIn);
        expect(state().built).toBe(0);
        expect(state().proposer).toBeGreaterThan(0);

        send(owner, Action.BuildTown, cottage);
        expect(state()).toEqual({ built: 1, proposer: 0 });
        expect(world.get(owner, Inventory)!.wood).toBe(10 - TOWN_BUILDINGS[cottage]!.wood);
        // The proposal is room state only; the saved town carries just the built cottage.
        expect(readHomestead(world, plot).town.cottage).toBe(1);
    } finally {
        app.dispose();
    }
});

test("the owner can decline a proposal or build the move-in directly", async () => {
    const { app, owner, guest, send, state } = await room();
    try {
        send(guest, Action.BuildTown, cottage);
        send(owner, Action.DeclineMoveIn);
        expect(state()).toEqual({ built: 0, proposer: 0 });

        send(owner, Action.BuildTown, cottage);
        expect(state()).toEqual({ built: 1, proposer: 0 });
        // A built cottage takes no further proposals.
        send(guest, Action.BuildTown, cottage);
        expect(state()).toEqual({ built: 1, proposer: 0 });
    } finally {
        app.dispose();
    }
});

test("other town buildings stay open to every seat", async () => {
    const { app, world, guest, plot, send } = await room();
    try {
        const bistro = TOWN_BUILDINGS.findIndex(({ id }) => id === "bistro");
        send(guest, Action.BuildTown, bistro);
        expect(world.get(plot, TownState)!.bistro).toBe(1);
    } finally {
        app.dispose();
    }
});

test("both clients see a guest's proposal and the owner's decision", async () => {
    const host = await local(farm, { rooms: true, seed: 9, faults: { minDelay: 0, maxDelay: 0, loss: 0, duplication: 0 } });
    const room = host.create()!;
    const seats = [await host.join(room.code, room.creator), await host.join(room.code)];
    const apps = await Promise.all(seats.map(seat => createApp({ defaults: false, plugins: [seat.plugin] })));
    const tick = () => {
        for (let i = 0; i < 16; i++) {
            host.pump(Time.FIXED_DT);
            for (const app of apps) {
                app.world.step(Time.FIXED_DT);
                app.world.resource(FarmSession).client?.update();
            }
        }
    };
    try {
        tick();
        const [owner, guest] = apps.map(app => app.world.resource(FarmSession).client!) as [FarmClient, FarmClient];
        owner.chooseAppearance(0);
        guest.chooseAppearance(1);
        tick();
        expect([owner.snapshot()!.ownSlot, guest.snapshot()!.ownSlot]).toEqual([0, 1]);
        guest.buildTown(cottage);
        tick();
        expect([owner.snapshot()!.moveInProposer, guest.snapshot()!.moveInProposer]).toEqual([1, 1]);
        owner.declineMoveIn();
        tick();
        expect([owner.snapshot()!.moveInProposer, guest.snapshot()!.moveInProposer]).toEqual([-1, -1]);
    } finally {
        for (const app of apps) app.dispose();
        host.dispose();
    }
});

test("Town & Bonds lets a guest propose and the owner decline, then confirm and keep the move-in", async () => {
    const session = await openRoom(worldSave, true);
    let saved: unknown;
    const spent: number[] = [];
    try {
        const guestClient = await session.join();
        session.tick();
        /** The move-in row as one seat reads it, and its buttons bound the way the panel binds them. */
        const town = (client: () => FarmClient) => {
            const row = () => townRows(client().snapshot()!, 600, {
                buildTown: (idx, price) => { spent.push(price); client().buildTown(idx); },
                proposeMoveIn: (idx) => client().buildTown(idx),
                declineMoveIn: () => client().declineMoveIn(),
            })[cottage]!;
            return {
                detail: () => row().detail,
                buttons: () => row().actions.map(({ label, disabled }) => [label, Boolean(disabled)]),
                press(label: string) {
                    const action = row().actions.find((entry) => entry.label === label);
                    expect(action?.disabled ?? !action, label).toBe(false);
                    (action!.onClick as () => void)();
                    session.tick();
                },
            };
        };
        session.player().loadProfile(personalFixture({ wood: 10 }));
        session.player().chooseAppearance(0);
        guestClient().chooseAppearance(1);
        session.tick();
        const owner = town(session.player), guest = town(guestClient);
        const { price, wood } = TOWN_BUILDINGS[cottage]!;
        const cost = `(${price}c + ${wood}w)`;
        expect(owner.buttons()).toEqual([[`Build ${cost}`, false]]);

        guest.press("Propose Nessa's move-in");
        expect(guest.buttons()).toEqual([["Proposed · the owner decides", true]]);
        expect(owner.detail()).toContain("Jun proposed Nessa's move-in.");
        expect(owner.buttons()).toEqual([[`Confirm ${cost}`, false], ["Decline", false]]);
        owner.press("Decline");
        expect(guest.buttons()).toEqual([["Propose Nessa's move-in", false]]);
        expect(owner.detail()).not.toContain("proposed");
        expect(spent).toEqual([]);

        guest.press("Propose Nessa's move-in");
        owner.press(`Confirm ${cost}`);
        for (const seat of [owner, guest]) expect(seat.buttons()).toEqual([["Built ✓", true]]);
        expect(spent).toEqual([price]);
        expect(session.player().snapshot()!.wood).toBe(10 - wood);
        saved = JSON.parse(session.writes.at(-1)!);
    } finally { session.close(); }

    const later = await openRoom(saved, true);
    try {
        later.tick();
        expect(later.player().snapshot()).toMatchObject({ town: { cottage: 1 }, moveInProposer: -1 });
    } finally { later.close(); }
});
