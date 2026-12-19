import { expect, test } from "bun:test";
import { Zone } from "../../domain/map";
import { Market } from "../../domain/valley-events";
import { routeTo, valleyAccess } from "../../domain/valley-map";
import { courtApproach } from "../../domain/willowbank";
import { Action } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { legacyPersonal } from "../fixtures/personal";
import { openRoom, willow, worldSave } from "./checkpoint-fixture";

const court = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] };

test("the delivery intent accepts a choice, not a target seat", () => {
    const valid = (...args: number[]) => validateFarmIntent({ kind: "operation", values: [Action.VolunteerCrops, ...args] });
    expect(valid(0)).toBe(true);
    expect(valid(1)).toBe(true);
    for (const args of [[], [-1], [0.5], [2], [1, 0]]) expect(valid(...args)).toBe(false);
});

test("the volunteer replicates without a checkpoint write and leaves no claim for a reused slot", async () => {
    const room = await openRoom({ ...worldSave, resume: court }, true);
    try {
        room.tick();
        const owner = room.player();
        owner.volunteerCrops(true);
        owner.chooseAppearance(2);
        room.tick();
        expect(owner.snapshot()?.cropVolunteer).toBe(-1);
        owner.volunteerCrops(true);
        room.tick();
        expect(owner.snapshot()?.cropVolunteer).toBe(0);
        const guest = await room.join();
        room.tick();
        guest().chooseAppearance(1);
        guest().volunteerCrops(true);
        room.tick();
        expect(guest().snapshot()).toMatchObject({ cropVolunteer: 0, zone: Zone.Farm });
        expect(room.writes).toEqual([]);
        guest.leave();
        room.tick();
        expect(owner.snapshot()?.cropVolunteer).toBe(0);
        const witness = await room.join();
        room.tick();
        expect(witness().snapshot()?.cropVolunteer).toBe(0);
        room.player.leave();
        room.tick();
        const replacement = await room.join();
        room.tick();
        expect(replacement().snapshot()).toMatchObject({ ownSlot: 0, cropVolunteer: -1 });
        expect(witness().snapshot()?.cropVolunteer).toBe(-1);
    } finally { room.close(); }
});

test("a guest can take over without crops and any successful delivery clears the claim for both seats", async () => {
    const room = await openRoom({ ...worldSave, resume: court, market: Market.Trial }, true);
    try {
        const visitor = await room.join();
        room.tick();
        const owner = room.player(), guest = visitor();
        owner.loadProfile([...legacyPersonal]);
        owner.chooseAppearance(0);
        owner.volunteerCrops(true);
        guest.chooseAppearance(1);
        guest.travel(Zone.Willowbank);
        room.tick();
        expect(guest.snapshot()).toMatchObject({ zone: Zone.Willowbank, crops: 0, cropVolunteer: 0 });
        const path = routeTo(willow, court, valleyAccess(worldSave.story, Market.Trial))!;
        for (const [dx, dz] of path) { guest.move(dx, dz); room.tick(); }
        guest.volunteerCrops(true);
        room.tick();
        expect(owner.snapshot()?.cropVolunteer).toBe(1);
        guest.volunteerCrops(false);
        room.tick();
        expect(owner.snapshot()?.cropVolunteer).toBe(-1);
        guest.volunteerCrops(true);
        guest.donate();
        room.tick();
        expect(owner.snapshot()).toMatchObject({ crops: legacyPersonal[0], cropVolunteer: 1, market: Market.Trial });
        owner.donate();
        room.tick();
        guest.volunteerCrops(true);
        room.tick();
        for (const player of [owner, guest]) {
            expect(player.snapshot()).toMatchObject({ cropVolunteer: -1, market: Market.Trial | Market.Produce });
        }
        expect(owner.snapshot()?.crops).toBe(legacyPersonal[0] - 2);
        expect(guest.snapshot()?.crops).toBe(0);
        const saved: unknown = JSON.parse(room.writes.at(-1)!);
        expect(saved).toMatchObject({ market: Market.Trial | Market.Produce });
        expect(saved).not.toHaveProperty("cropVolunteer");
    } finally { room.close(); }
});
