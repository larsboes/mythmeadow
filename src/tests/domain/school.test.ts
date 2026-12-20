import { expect, test } from "bun:test";
import { TRAINING_XP_CAP } from "../../domain/creature-roster";
import { districtArena } from "../../domain/district-arenas";
import { regions } from "../../domain/map";
import { decodeHomestead, homesteadIntent, isHomesteadProgress, saveHomestead } from "../../domain/homestead-save";
import { applyTraining, Result, trainingDefaults, TrainingAction as A } from "../../domain/progression";
import {
    bookSite, canStartBook, chooseLesson, firstPage, lessonBook, recordLesson, resolvedLesson,
    schoolDoor, schoolJournal, schoolLead, validSchool, writtenLessons,
} from "../../domain/school";
import { Stage } from "../../domain/story";

const reed = lessonBook[0]!;
const trainer = { ...trainingDefaults, roster: { entries: [{ species: 0, xp: 0, shiny: false }], activeSlot: 0 } };

test("only a real braced lunge at Reed Ring writes Dewfin’s lesson, even in defeat", () => {
    const { opponent, mode } = reed.venue;
    const ring = applyTraining(trainer, A.DistrictArena, -1, mode)!;
    const wild = applyTraining(trainer, A.Challenge, opponent)!;
    const spar = applyTraining(trainer, A.Arena, -1, opponent)!;
    const brace = (state: typeof ring, stage: number = Stage.Complete) =>
        resolvedLesson(stage, state, A.Brace, applyTraining(state, A.Brace, -1)!);
    for (const other of [wild, spar]) {
        expect(other.opponent).toBe(ring.opponent);
        expect(brace({ ...other, turn: 2 })).toBeUndefined();
    }
    const lunge = { ...ring, turn: 2 };
    expect(brace(ring)).toBeUndefined();
    expect(brace(lunge, Stage.Evolved)).toBeUndefined();
    expect(brace(lunge)).toEqual(reed);
    expect(brace({ ...lunge, rivalStatus: 1, rivalStamina: 3 })).toBeUndefined();
    expect(resolvedLesson(Stage.Complete, lunge, A.Strike, applyTraining(lunge, A.Strike, -1)!)).toBeUndefined();
    const tired = { ...lunge, stamina: 1, roster: { ...trainer.roster, entries: [{ species: 0, xp: TRAINING_XP_CAP, shiny: false }] } };
    expect(applyTraining(tired, A.Brace, -1)!.result).toBe(Result.Lost);
    expect(brace(tired)).toEqual(reed);
});

test("every ring has one stable lesson ID, including both Glowmoth venues", () => {
    expect(lessonBook.map(({ id, venue }) => [id, venue.mode])).toEqual([[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]]);
    const rings = regions.flatMap((_, zone) => districtArena(zone) ?? []);
    expect(new Set(lessonBook.map(({ venue }) => venue))).toEqual(new Set(rings));
    let pages = firstPage;
    for (const lesson of lessonBook) {
        const ring = applyTraining(trainer, A.DistrictArena, -1, lesson.venue.mode)!;
        const turn = lesson.venue.rule === "legendary" ? lesson.venue.phases[0].chargeEvery : lesson.venue.rule === "signal" ? 2 : 3;
        let before = ring;
        for (let i = 1; i <= turn; i++) {
            const after = applyTraining(before, A.Brace, -1)!;
            expect(resolvedLesson(Stage.Complete, before, A.Brace, after)).toEqual(i === turn ? lesson : undefined);
            before = after;
        }
        pages |= lesson.bit;
        expect(writtenLessons(pages)).toHaveLength(lesson.id);
    }
});

test("only Iona at home can open the book, once, after the gift", () => {
    expect(canStartBook(Stage.Complete, 0, schoolDoor)).toBe(true);
    expect(canStartBook(Stage.Evolved, 0, schoolDoor)).toBe(false);
    expect(canStartBook(Stage.Complete, firstPage, schoolDoor)).toBe(false);
    expect(canStartBook(Stage.Complete, 0, { ...schoolDoor, x: 8 })).toBe(false);
    expect(canStartBook(Stage.Complete, 0, { ...schoolDoor, zone: reed.venue.zone })).toBe(false);
});

test("two different pages can be compared from afar but only the proposed one can be pinned at home", () => {
    const one = { lessons: firstPage | reed.bit, practiced: 0, pinnedLesson: 0, lessonProposal: 0 };
    const away = { ...bookSite, zone: reed.venue.zone };
    expect(chooseLesson(one, away, reed.id, false)).toBeUndefined();
    expect(validSchool(Stage.Complete, { ...one, pinnedLesson: reed.id })).toBe(false);
    const two = { ...one, lessons: one.lessons | lessonBook[1]!.bit };
    expect(chooseLesson(two, away, lessonBook[2]!.id, false)).toBeUndefined();
    const proposal = chooseLesson(two, away, reed.id, false)!;
    expect(chooseLesson(proposal, away, reed.id, true)).toBeUndefined();
    expect(chooseLesson(proposal, bookSite, lessonBook[1]!.id, true)).toBeUndefined();
    const pinned = chooseLesson(proposal, bookSite, reed.id, true)!;
    expect(pinned).toEqual({ ...two, pinnedLesson: reed.id });
    expect(validSchool(Stage.Complete, pinned)).toBe(true);
});

test("practice follows the pin, survives a new choice and never replaces an earlier page", () => {
    const lantern = lessonBook[1]!;
    const start = { lessons: 0, practiced: 0, pinnedLesson: 0, lessonProposal: 0 };
    expect(recordLesson(start, reed)).toBeUndefined();
    const first = recordLesson({ ...start, lessons: firstPage }, lantern)!;
    const two = recordLesson(first, reed)!;
    expect(recordLesson(two, reed)).toBeUndefined();
    const pinned = { ...two, pinnedLesson: reed.id };
    expect(recordLesson(pinned, lantern)).toBeUndefined();
    const practiced = recordLesson(pinned, reed)!;
    expect(practiced).toEqual({ ...pinned, practiced: reed.bit });
    expect(recordLesson(practiced, reed)).toBeUndefined();
    const other = chooseLesson({ ...practiced, lessonProposal: lantern.id }, bookSite, lantern.id, true)!;
    expect(recordLesson(other, lantern)).toMatchObject({ lessons: two.lessons, practiced: reed.bit | lantern.bit });
    expect(validSchool(Stage.Complete, other)).toBe(true);
    for (const invalid of [{ practiced: firstPage }, { practiced: lessonBook[2]!.bit }, { pinnedLesson: 0 }]) {
        expect(validSchool(Stage.Complete, { ...practiced, ...invalid })).toBe(false);
    }
});

test("the journal names what waits and ignores live proposals and private access", () => {
    const story = { stage: Stage.Complete, channel: 1, form: 1, experience: 1, proposal: 1 };
    const start = { lessons: 0, practiced: 0, pinnedLesson: 0, lessonProposal: 0, story,
        training: trainer, market: 0, ferry: 0, town: { pavilion: 0 } };
    expect(schoolJournal(Stage.Evolved, start)).toEqual([]);
    expect(schoolJournal(Stage.Complete, start).at(-1)).toContain("Mosskip");
    const one = { ...start, lessons: firstPage | reed.bit };
    expect(schoolLead(one).walks).toEqual([lessonBook[1]!]);
    expect(schoolJournal(Stage.Complete, one).at(-1)).toContain("second page");
    const boss = lessonBook.find(({ venue }) => venue.rule === "legendary")!;
    const two = { ...one, lessons: one.lessons | boss.bit };
    const proposal = { ...two, lessonProposal: boss.id };
    expect(schoolLead(proposal).text).toContain("Proposed");
    expect(schoolJournal(Stage.Complete, proposal)).toEqual(schoolJournal(Stage.Complete, two));
    const pinned = { ...two, pinnedLesson: boss.id };
    expect(schoolLead(pinned).text).toContain("open the way");
    expect(schoolLead(pinned).walks).toEqual([]);
    const won = { ...pinned, training: { ...trainer, legendary: { defeated: 1, caught: 0 } } };
    expect(schoolLead(won).text).toContain("another pupil");
    expect(schoolJournal(Stage.Complete, won)).toEqual(schoolJournal(Stage.Complete, pinned));
    const log = schoolJournal(Stage.Complete, { ...pinned, practiced: boss.bit });
    expect(log.join(" ")).toContain(boss.pupil);
    expect(log.at(-1)).toContain("Still waiting for a pupil: Reed Ring");
});

test("school pages pad earlier tails and reject missing words and impossible chapters", () => {
    const old = saveHomestead({ garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 0, collectedForage: 0, market: 0,
        story: { stage: Stage.Complete, channel: 1, form: 1, experience: 1, proposal: 1 }, harvested: true });
    expect(isHomesteadProgress(homesteadIntent(old)!)).toBe(true);
    const school = { lessons: firstPage | reed.bit, practiced: 0, pinnedLesson: 0 };
    const save = saveHomestead({ ...old, ...school });
    const values = homesteadIntent(save)!;
    expect(isHomesteadProgress(values)).toBe(true);
    expect(decodeHomestead(values)).toMatchObject({ bellClues: 0, supper: 0, ...school });
    for (const field of Object.keys(school)) expect(homesteadIntent({ ...save, [field]: undefined })).toBeUndefined();
    for (const end of [-1, -2]) expect(isHomesteadProgress(values.slice(0, end))).toBe(false);
    for (const bad of [{ lessons: reed.bit }, { lessons: 0xffffffff }, { practiced: 1 }, { pinnedLesson: 99 }, { story: { ...old.story, stage: Stage.Bond } }]) {
        expect(isHomesteadProgress(homesteadIntent({ ...save, ...bad })!)).toBe(false);
    }
});
