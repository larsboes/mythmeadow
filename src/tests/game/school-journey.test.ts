import { expect, test } from "bun:test";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { Result, TrainingAction as T } from "../../domain/progression";
import { bookSite, firstPage, lessonBook, lessonLine, schoolDoor, schoolJournal, schoolLead, writtenLessons } from "../../domain/school";
import { Channel, Form, Stage } from "../../domain/story";
import { routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient } from "../../game/schema";
import { personalFixture } from "../fixtures/personal";
import { goOnline, home, openRoom, worldSave } from "./checkpoint-fixture";

const farm = { ...worldSave, discovered: 0,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm } };
const pupil = personalFixture({ roster: { activeSlot: 0, entries: [{ species: 0, xp: 0, shiny: false }] } });
const reed = lessonBook[0]!;
const lantern = lessonBook[1]!;

type Room = Awaited<ReturnType<typeof openRoom>>;
type Lesson = typeof lessonBook[number];

/** One seat in the room, moved and acted for the way the browser would, confirming each step. */
function seat(room: Room, client: () => FarmClient) {
    const snap = () => client().snapshot()!;
    const own = () => snap().players.find(({ slot }) => slot === snap().ownSlot)!;
    const at = (): ValleyPosition => ({ zone: own().zone, x: own().x, z: own().z });
    const act = (send: (player: FarmClient) => void) => { send(client()); room.tick(); };
    const go = (target: ValleyPosition) => {
        const { story, market, ferry, training } = snap();
        const path = routeTo(at(), target, valleyAccess(story, market, ferry, training.roster));
        expect(path, `route to ${JSON.stringify(target)}`).toBeDefined();
        for (const [dx, dz] of path!) act((player) => player.move(dx, dz));
        expect(at()).toEqual(target);
    };
    return {
        snap, act, go,
        lead: () => schoolLead(snap()).text,
        pages: () => writtenLessons(snap().lessons).map((lesson) => lessonLine(lesson, snap().practiced)),
        journal: () => schoolJournal(snap().story.stage, snap()).join(" "),
        /** Brace from the first turn through the lunge on `turn`, then strike until the bout ends, and leave. */
        practice({ venue: { zone, tile: [x, z] } }: Lesson, turn: number) {
            go({ zone, x, z });
            act((player) => player.train(T.DistrictArena));
            for (let i = 1; i <= turn; i++) {
                act((player) => player.train(T.Brace));
                expect(snap().training.turn).toBe(i);
            }
            for (let i = turn; i < 12 && snap().training.result === Result.Active; i++) act((player) => player.train(T.Strike));
            expect(snap().training.result).not.toBe(Result.Active);
            act((player) => player.train(T.Leave));
        },
        save(profile: SavedProfile, mode: "homestead" | "invite") {
            createProgressSaver(mode, profile, () => {}, () => {})(snap(), own());
        },
    };
}

test("a guest’s Reed Ring lesson stays in Quest after Continue clears the bout", async () => {
    const room = await openRoom(farm, true);
    const guestProfile: SavedProfile = {};
    let checkpoint: unknown;
    try {
        const guestClient = await room.join();
        room.tick();
        const owner = seat(room, room.player), guest = seat(room, guestClient);
        for (const reader of [owner, guest]) reader.act((player) => player.loadProfile(pupil));
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        expect(owner.lead()).toContain("little Mosskip");
        owner.go(schoolDoor);
        owner.act((player) => player.startBook());
        expect(guest.snap().lessons).toBe(firstPage);

        // A braced lunge at each ring writes its page for both readers, win or lose.
        guest.practice(reed, 3);
        for (const reader of [owner, guest]) expect(reader.pages()).toEqual([lessonLine(reed, 0)]);
        owner.practice(lantern, 2);
        for (const reader of [owner, guest]) {
            expect(reader.pages()).toEqual([lessonLine(reed, 0), lessonLine(lantern, 0)]);
            expect(reader.lead()).toContain("Compare the pages");
        }
        expect(owner.journal()).toContain("Compare the pages");

        guest.act((player) => player.proposeLesson(lantern.id));
        expect(owner.lead()).toContain("Every page stays");
        expect(owner.journal()).not.toContain("Proposed: Lantern Steps");
        owner.go(bookSite);
        owner.act((player) => player.pinLesson(lantern.id));
        expect(guest.lead()).toContain("Pinned: Lantern Steps");
        expect(guest.lead()).toContain("No egg needed");
        guest.save(guestProfile, "invite");
        checkpoint = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    const later = await openRoom(checkpoint, true);
    try {
        later.tick();
        const guestClient = await later.join();
        later.tick();
        const owner = seat(later, later.player), guest = seat(later, guestClient);
        owner.act((player) => player.loadProfile(pupil));
        guest.act((player) => player.loadProfile(guestProfile.personal!));
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        expect(owner.lead()).toContain("Pinned: Lantern Steps");
        expect(owner.journal()).toContain("Pinned: Lantern Steps");
        expect(guest.pages().join(" ")).not.toContain("Pupil’s note");

        guest.practice(lantern, 2);
        expect(owner.journal()).toContain(lantern.pupil);
        expect(owner.journal()).toContain("Still waiting for a pupil: Reed Ring");
        for (const reader of [owner, guest]) {
            expect(reader.pages()).toEqual([lessonLine(reed, 0), lessonLine(lantern, lantern.bit)]);
            expect(reader.pages()[1]).toContain(lantern.pupil);
            expect(reader.pages()[0]).not.toContain("Pupil’s note");
        }
    } finally { later.close(); }
});

test("Go online keeps a practiced page and leaves the other waiting at the cottage", async () => {
    const solo = await openRoom({ ...farm, lessons: firstPage | reed.bit | lantern.bit, practiced: 0, pinnedLesson: reed.id }, true);
    let online: Room;
    try {
        solo.tick();
        const owner = seat(solo, solo.player);
        owner.act((player) => player.loadProfile(pupil));
        owner.act((player) => player.chooseAppearance(0));
        owner.practice(reed, 3);
        expect(owner.pages()).toEqual([lessonLine(reed, reed.bit), lessonLine(lantern, 0)]);
        owner.go(home);
        online = await goOnline(solo);
    } finally { solo.close(); }

    try {
        const guestClient = await online.join();
        online.tick();
        const owner = seat(online, online.player), guest = seat(online, guestClient);
        guest.act((player) => player.chooseAppearance(1));
        for (const reader of [owner, guest]) {
            expect(reader.pages()).toEqual([lessonLine(reed, reed.bit), lessonLine(lantern, 0)]);
            expect(reader.lead()).toContain("Still waiting for a pupil: Lantern Steps");
        }
        // The owner arrives beside the book, so the next page can be pinned without a step.
        expect(online.position()).toMatchObject(home);
        owner.act((player) => player.proposeLesson(lantern.id));
        owner.act((player) => player.pinLesson(lantern.id));
        for (const reader of [owner, guest]) {
            expect(reader.lead()).toContain("Pinned: Lantern Steps");
            expect(reader.pages()[0]).toContain(reed.pupil);
        }
        // Only the reader without a companion is sent to find one. The owner's Mosskip came along.
        expect(guest.lead()).toContain("Befriend a companion first");
        expect(owner.lead()).not.toContain("Befriend a companion first");
        expect(JSON.parse(online.writes.at(-1)!)).toMatchObject({ practiced: reed.bit, pinnedLesson: lantern.id });
    } finally { online.close(); }
});
