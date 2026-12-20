import { expect, test } from "bun:test";
import { Ferry } from "../../domain/ferry-quest";
import { Zone } from "../../domain/map";
import { Channel, Form, Stage } from "../../domain/story";
import { SupperAction as A, SupperStep as S } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { addPacked } from "../../domain/valley-items";
import { courtApproach } from "../../domain/willowbank";
import { Action } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { personalFixture } from "../fixtures/personal";
import { openRoom, worldSave } from "./checkpoint-fixture";

const farm = { ...worldSave, market: Market.Open, bellClues: 1, bellSite: 0, callPending: 0,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm } };
const court = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] };

test("a bell-era save starts supper at zero and the wish survives a restart", async () => {
    const valid = (...args: number[]) => validateFarmIntent({ kind: "operation", values: [Action.Supper, ...args] });
    expect(valid(A.Wish)).toBe(true);
    for (const args of [[], [0], [999], [A.Bowl, 1]]) expect(valid(...args)).toBe(false);
    const room = await openRoom({ ...farm, resume: { zone: Zone.Farm, x: 2, z: 4 } }, true);
    try {
        room.tick();
        const owner = room.player();
        expect(owner.snapshot()).toMatchObject({ supper: 0, supperSpot: 0, bellClues: 1 });
        owner.chooseAppearance(0);
        owner.supperAction(A.Wish);
        owner.supperAction(A.Invite);
        room.tick();
        const later = await openRoom(JSON.parse(room.writes.at(-1)!), true);
        try {
            later.tick();
            expect(later.player().snapshot()).toMatchObject({ supper: S.Wish, supperSpot: 0, bellClues: 1 });
        } finally { later.close(); }
    } finally { room.close(); }
});

test("the room charges only one local cook, never a remote guest or the wrong bag", async () => {
    const room = await openRoom({ ...farm, resume: court, ferry: Ferry.Creek, supper: S.Ready, supperSpot: 0 }, true);
    try {
        const guest = await room.join();
        room.tick();
        const owner = room.player();
        guest().loadProfile(personalFixture({ dishBag: addPacked(0, 1, 1) }));
        guest().chooseAppearance(1);
        owner.loadProfile(personalFixture({ crops: 1, dishBag: 1 }));
        owner.chooseAppearance(0);
        guest().supperAction(A.Bowl);
        owner.supperAction(A.Bowl);
        room.tick();
        expect(owner.snapshot()).toMatchObject({ supper: S.Ready, dishBag: 1 });
        owner.cook(1);
        owner.supperAction(A.Bowl);
        owner.supperAction(A.Bowl);
        room.tick();
        expect(owner.snapshot()).toMatchObject({ dishBag: 1, dishCrowns: 0, supper: S.Bowl });
        expect(owner.snapshot()?.dishBoost).toBeUndefined();
        expect(guest().snapshot()).toMatchObject({ dishBag: addPacked(0, 1, 1), supper: S.Bowl });
        expect(JSON.parse(room.writes.at(-1)!)).not.toHaveProperty("dishBag");
    } finally { room.close(); }
});
