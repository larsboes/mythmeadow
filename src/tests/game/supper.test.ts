import { expect, test } from "bun:test";
import { Ferry } from "../../domain/ferry-quest";
import { encodeDecor, Zone } from "../../domain/map";
import { Channel, Form, Stage } from "../../domain/story";
import { SupperAction as A, SupperStep as S, supperWord } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { addPacked } from "../../domain/valley-items";
import { courtApproach } from "../../domain/willowbank";
import { steppedFarm } from "./stepped-farm";
import { homesteadIntent } from "../../domain/homestead-save";
import { Action } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { personalFixture } from "../fixtures/personal";
import { openRoom, worldSave } from "./checkpoint-fixture";

const farm = { ...worldSave, market: Market.Open, bellClues: 1, bellSite: 0, callPending: 0,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm } };
const court = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] };

const read = { ...farm, ferry: Ferry.Ridge, supper: S.Read, supperSpot: 0 };

test("only the chosen tile and tart survive the live proposal and restart", async () => {
    const room = await openRoom(read, true);
    const spot = supperWord(3, 4);
    try {
        const guest = await room.join();
        room.tick();
        const owner = room.player();
        owner.chooseAppearance(0);
        guest().loadProfile(personalFixture({ dishBag: 2 }));
        guest().chooseAppearance(1);
        owner.supperAction(A.Propose, spot);
        room.tick();
        expect(guest().snapshot()?.supperProposal).toBe(spot);
        guest().supperAction(A.Confirm, supperWord(4, 4));
        room.tick();
        expect(owner.snapshot()?.supperSpot).toBe(0);
        guest().supperAction(A.Confirm, spot);
        room.tick();
        guest().supperAction(A.Tart);
        guest().supperAction(A.Tart);
        room.tick();
        expect(owner.snapshot()).toMatchObject({ supperSpot: spot, supper: S.Tart, dishBag: 0 });
        expect(guest().snapshot()).toMatchObject({ dishBag: 1, dishCrowns: 0 });
        expect(guest().snapshot()?.dishBoost).toBeUndefined();
        const saved = JSON.parse(room.writes.at(-1)!);
        expect(saved).not.toHaveProperty("supperProposal");
        const later = await openRoom(saved, true);
        try {
            later.tick();
            expect(later.player().snapshot()).toMatchObject({ supper: S.Tart, supperSpot: spot, supperProposal: 0 });
        } finally { later.close(); }
    } finally { room.close(); }
});

test("a guest adds tart after the marked bench’s heart expires", async () => {
    const session = await steppedFarm(31);
    try {
        const { players, advance, server } = session;
        const owner = players[0]!, guest = players[1]!;
        const word = encodeDecor(1, 3, 4)!;
        const spot = supperWord(3, 4);
        owner.loadHomestead(homesteadIntent({ ...read, decor: [word, 0, 0, 0] })!);
        owner.chooseAppearance(0);
        guest.loadProfile(personalFixture({ dishBag: 1 }));
        guest.chooseAppearance(1);
        owner.showDecor(0, word);
        await advance();
        const until = guest.snapshot()!.showcase!.until;
        guest.supperAction(A.Propose, spot);
        await advance();
        expect(owner.snapshot()?.supperProposal).toBe(spot);
        owner.supperAction(A.Confirm, spot);
        await advance(until - server.time.fixedTick);
        await advance();
        expect(guest.snapshot()?.showcase).toBeUndefined();
        expect(guest.snapshot()?.supperSpot).toBe(spot);
        guest.supperAction(A.Tart);
        await advance();
        expect(owner.snapshot()?.supper).toBe(S.Tart);
        expect(guest.snapshot()?.dishBag).toBe(0);
    } finally { await session.dispose(); }
});

test("a bell-era save starts supper at zero and the wish survives a restart", async () => {
    const valid = (...args: number[]) => validateFarmIntent({ kind: "operation", values: [Action.Supper, ...args] });
    expect(valid(A.Wish)).toBe(true);
    expect(valid(A.Propose, supperWord(3, 4))).toBe(true);
    expect(valid(A.Confirm)).toBe(false);
    expect(valid(A.Confirm, supperWord(2, 3))).toBe(false);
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
