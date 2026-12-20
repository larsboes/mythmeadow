import { expect, test } from "bun:test";
import { TrainingAction as A } from "../../domain/progression";
import { species } from "../../domain/species";
import { SupperStep } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { personalFixture } from "../fixtures/personal";
import { firstPage, lessonBook } from "../../domain/school";
import { Channel, Form, Stage } from "../../domain/story";
import { Action } from "../../game/schema";
import { validateFarmIntent } from "../../game/validation";
import { openRoom, worldSave } from "./checkpoint-fixture";

const farm = { ...worldSave, story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: 0 } };
const reed = lessonBook[0]!;
const lantern = lessonBook[1]!;
const pages = { lessons: firstPage | reed.bit | lantern.bit, practiced: 0, pinnedLesson: 0 };

test("a legacy farm opens without lessons and cannot import a page as an action", async () => {
    const valid = (...values: number[]) => validateFarmIntent({ kind: "operation", values });
    expect(valid(Action.StartBook)).toBe(true);
    expect(valid(Action.StartBook, reed.id)).toBe(false);
    for (const action of [Action.ProposeLesson, Action.PinLesson]) {
        expect(valid(action, reed.id)).toBe(true);
        for (const args of [[], [0], [1.5], [99], [1, 2]]) expect(valid(action, ...args)).toBe(false);
    }
    const room = await openRoom({ ...farm, market: Market.Open, supper: SupperStep.Invited, supperSpot: 0 }, true);
    try {
        room.tick();
        const owner = room.player();
        owner.chooseAppearance(0);
        owner.startBook(); // The arrival tile is too far from Iona.
        owner.proposeLesson(reed.id);
        room.tick();
        expect(owner.snapshot()).toMatchObject({ supper: SupperStep.Invited, lessons: 0, practiced: 0, pinnedLesson: 0, lessonProposal: 0 });
    } finally { room.close(); }
});

test("a pupil’s lunge is shared and saved, but the bout and the pupil’s roster are private", async () => {
    const { zone, tile: [x, z] } = reed.venue;
    const room = await openRoom({ ...farm, ...pages, pinnedLesson: reed.id, resume: { zone, x, z } }, true);
    try {
        const guest = await room.join();
        room.tick();
        const owner = room.player();
        const siltwhorl = species.findIndex(creature => creature.key === "siltwhorl");
        owner.loadProfile(personalFixture({ roster: { activeSlot: 0, entries: [{ species: siltwhorl, xp: 0, shiny: false }] } }));
        owner.chooseAppearance(0);
        guest().chooseAppearance(1);
        owner.train(A.DistrictArena);
        owner.train(A.Brace);
        owner.train(A.Brace);
        room.tick();
        expect(owner.snapshot()?.training.turn).toBe(2);
        expect(guest().snapshot()?.practiced).toBe(0);
        owner.train(A.Brace);
        room.tick();
        expect(owner.snapshot()?.training.turn).toBe(3);
        expect(guest().snapshot()).toMatchObject({ practiced: reed.bit, lessons: pages.lessons,
            training: { turn: 0, roster: { entries: [] } } });
        const later = await openRoom(JSON.parse(room.writes.at(-1)!), true);
        try {
            later.tick();
            expect(later.player().snapshot()).toMatchObject({ lessons: pages.lessons, practiced: reed.bit, pinnedLesson: reed.id,
                training: { turn: 0 } });
        } finally { later.close(); }
    } finally { room.close(); }
});

test("a live proposal reaches the other seat, but only the confirmed page reaches the checkpoint", async () => {
    const room = await openRoom({ ...farm, ...pages }, true);
    try {
        const guest = await room.join();
        room.tick();
        const owner = room.player();
        owner.chooseAppearance(0);
        guest().chooseAppearance(1);
        guest().proposeLesson(reed.id);
        room.tick();
        expect(owner.snapshot()?.lessonProposal).toBe(reed.id);
        owner.pinLesson(lantern.id);
        room.tick();
        expect(guest().snapshot()?.pinnedLesson).toBe(0);
        owner.pinLesson(reed.id);
        room.tick();
        guest().proposeLesson(lantern.id);
        room.tick();
        expect(guest().snapshot()?.pinnedLesson).toBe(reed.id);
        expect(owner.snapshot()?.lessonProposal).toBe(lantern.id);
        const saved = JSON.parse(room.writes.at(-1)!);
        expect(saved.lessonProposal).toBeUndefined();
        const later = await openRoom(saved, true);
        try {
            later.tick();
            expect(later.player().snapshot()).toMatchObject({ ...pages, pinnedLesson: reed.id, lessonProposal: 0 });
        } finally { later.close(); }
    } finally { room.close(); }
});
