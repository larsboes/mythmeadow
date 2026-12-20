import { expect, test } from "bun:test";
import { BellAction as A, bellJournal, Clue, echoed } from "../../domain/bell";
import { regionLandmarks, Zone } from "../../domain/map";
import { Channel, Form, Stage } from "../../domain/story";
import { Action } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { home, openRoom, worldSave } from "./checkpoint-fixture";

const complete = { ...worldSave, discovered: 2 ** regionLandmarks.length - 1,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm } };

test("even with both notes the map can only be traced and read at the shrine", async () => {
    const bellClues = Clue.Knock | Clue.Stone | Clue.Bird;
    const room = await openRoom({ ...complete, bellClues, bellSite: 0, callPending: 0 }, true);
    try {
        room.tick();
        room.player().chooseAppearance(0);
        room.player().bellAction(A.Trace);
        room.player().bellAction(A.Read);
        room.tick();
        expect(room.player().snapshot()?.bellClues).toBe(bellClues);
    } finally { room.close(); }
});

test("Rainmantle answers only at the dry bed and misses stay in the room", async () => {
    const bellClues = Clue.Knock | Clue.Stone | Clue.Bird | Clue.Traced | Clue.Map;
    const room = await openRoom({ ...complete, bellClues, bellSite: 0, callPending: 0,
        resume: { zone: Zone.Farm, x: 4, z: 4 } }, true);
    try {
        room.tick();
        const owner = room.player();
        owner.chooseAppearance(0);
        owner.bellAction(A.Quick);
        room.tick();
        expect(owner.snapshot()?.bellClues).toBe(bellClues);
        owner.move(0, 1);
        room.tick();
        owner.bellAction(A.Long);
        room.tick();
        expect(owner.snapshot()?.missedReply).toBe(1);
        owner.bellAction(A.Quick);
        room.tick();
        expect(owner.snapshot()).toMatchObject({ bellClues: bellClues | Clue.Reply, missedReply: 0 });
        expect(JSON.parse(room.writes.at(-1)!)).not.toHaveProperty("missedReply");
    } finally { room.close(); }
});

test("a guest can propose from away, but a stale or distant confirmation cannot hang a bell", async () => {
    const room = await openRoom({ ...complete, resume: home, bellClues: echoed, bellSite: 0, callPending: 0 }, true);
    try {
        const guest = await room.join();
        room.tick();
        const owner = room.player();
        owner.chooseAppearance(0);
        guest().chooseAppearance(1);
        guest().bellAction(A.Gate);
        room.tick();
        expect(owner.snapshot()?.bellProposal).toBe(2);
        owner.bellAction(A.HangGate);
        room.tick();
        expect(owner.snapshot()?.bellSite).toBe(0);
        owner.bellAction(A.Beds);
        room.tick();
        owner.bellAction(A.HangGate);
        room.tick();
        expect(guest().snapshot()).toMatchObject({ bellSite: 0, bellProposal: 1 });
        expect(room.writes).toEqual([]);
        owner.bellAction(A.HangBeds);
        room.tick();
        expect(guest().snapshot()).toMatchObject({ bellSite: 1, bellProposal: 0 });
        const saved = JSON.parse(room.writes.at(-1)!);
        expect(saved).toMatchObject({ bellSite: 1 });
        expect(saved).not.toHaveProperty("bellProposal");
    } finally { room.close(); }
});

test("an open gate call persists until answered from the lookout, not the garden", async () => {
    const pending = { ...complete, bellClues: echoed, bellSite: 2, callPending: 1 };
    const wrong = await openRoom({ ...pending, resume: { zone: Zone.Farm, x: 4, z: 5 } }, true);
    try {
        wrong.tick();
        wrong.player().chooseAppearance(0);
        wrong.player().bellAction(A.Answer);
        wrong.player().bellAction(A.Call);
        wrong.tick();
        expect(wrong.player().snapshot()).toMatchObject({ bellSite: 2, callPending: 1 });
        expect(wrong.writes).toEqual([]);
    } finally { wrong.close(); }
    const room = await openRoom({ ...pending, resume: { zone: Zone.Willowbank, x: 10, z: 8 } }, true);
    try {
        room.tick();
        room.player().chooseAppearance(0);
        room.player().bellAction(A.Answer);
        room.tick();
        expect(room.player().snapshot()).toMatchObject({ bellClues: echoed | Clue.Answered, callPending: 0 });
        const saved = JSON.parse(room.writes.at(-1)!);
        expect(saved).toMatchObject({ bellSite: 2, callPending: 0 });
        const later = await openRoom(saved, true);
        try {
            later.tick();
            const state = later.player().snapshot()!;
            expect(bellJournal(state.story, state).at(-1)).toContain("Nessa heard the answer");
        } finally { later.close(); }
    } finally { room.close(); }
});

test("a legacy farm records a previously discovered bellstone only from its bank and restores the handoff", async () => {
    const valid = (...args: number[]) => validateFarmIntent({ kind: "operation", values: [Action.Bell, ...args] });
    expect(valid(A.Listen)).toBe(true);
    for (const args of [[], [0], [999], [A.Listen, 0]]) expect(valid(...args)).toBe(false);
    const record = { ...complete, resume: { zone: Zone.Farm, x: 4, z: 4 } };
    const room = await openRoom(record, true);
    let saved: string;
    try {
        const guest = await room.join();
        room.tick();
        const owner = room.player();
        expect(owner.snapshot()).toMatchObject({ bellClues: 0, bellSite: 0, callPending: 0 });
        owner.chooseAppearance(0);
        guest().chooseAppearance(1);
        owner.bellAction(A.Follow);
        owner.bellAction(A.Listen);
        owner.bellAction(A.Read);
        room.tick();
        expect(guest().snapshot()?.bellClues).toBe(Clue.Knock);
        owner.travel(Zone.Willowbank);
        room.tick();
        owner.bellAction(A.Listen);
        room.tick();
        expect(owner.snapshot()?.bellClues).toBe(Clue.Knock);
        for (let i = 0; i < 10; i++) {
            owner.move(0, 1);
            room.tick();
        }
        owner.bellAction(A.Listen);
        room.tick();
        expect(guest().snapshot()).toMatchObject({ bellClues: Clue.Knock | Clue.Stone, bellSender: 1, discovered: complete.discovered });
        saved = room.writes.at(-1)!;
        expect(JSON.parse(saved)).not.toHaveProperty("bellSender");
    } finally { room.close(); }
    const later = await openRoom(JSON.parse(saved), true);
    try {
        later.tick();
        expect(later.player().snapshot()).toMatchObject({ bellClues: Clue.Knock | Clue.Stone, bellSender: 0 });
    } finally { later.close(); }
});
