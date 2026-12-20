import { expect, test } from "bun:test";
import { decodeHomestead, homesteadIntent, isHomesteadProgress } from "../../domain/homestead-save";
import { Zone } from "../../domain/map";
import { Channel, Form, Stage } from "../../domain/story";
import { SupperAction as A, SupperStep as S, supperLead, takeSupperAction } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { addPacked } from "../../domain/valley-items";
import { courtApproach } from "../../domain/willowbank";

const story = { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: 0 };
const start = { story, market: Market.Open, ferry: 0, supper: 0, supperSpot: 0 };
const court = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] };
const invited = { ...start, supper: S.Invited };
const bag = addPacked(0, 1, 2);

test("only the reopened market offers Iona’s wish after the gift", () => {
    expect(supperLead({ ...start, story: { ...story, stage: Stage.Evolved } })).toBeUndefined();
    expect(supperLead({ ...start, market: Market.Produce })?.offers).toEqual([]);
    expect(takeSupperAction(start, court, 0, A.Wish)).toBeUndefined();
    expect(takeSupperAction(start, { zone: Zone.Farm, x: 2, z: 4 }, 0, A.Wish)?.supper).toBe(S.Wish);
    expect(takeSupperAction({ ...start, supper: S.Wish }, court, 0, A.Invite)?.supper).toBe(S.Invited);
});

test("one bowl per open invitation, only at the court and never a different dish", () => {
    expect(takeSupperAction(start, court, bag, A.Bowl)).toBeUndefined();
    expect(takeSupperAction(invited, { ...court, zone: Zone.Farm }, bag, A.Bowl)).toBeUndefined();
    expect(takeSupperAction(invited, court, 1, A.Bowl)).toBeUndefined();
    const next = takeSupperAction(invited, court, bag, A.Bowl)!;
    expect(next).toMatchObject({ supper: S.Bowl, dishBag: addPacked(0, 1, 1) });
    expect(takeSupperAction({ ...invited, ...next }, court, bag, A.Bowl)).toBeUndefined();
});

test("supper pads an absent bell and rejects incomplete or impossible tails", () => {
    const save = { ...invited, version: 2, garden: [0, 0, 0, 0, 0], decor: [0, 0, 0, 0],
        town: { bistro: 0, atelier: 0, greenhouse: 0, pavilion: 0 }, discovered: 0, collectedForage: 0, harvested: true };
    const words = homesteadIntent(save)!;
    expect(isHomesteadProgress(words)).toBe(true);
    expect(decodeHomestead(words)).toMatchObject({ bellClues: 0, bellSite: 0, callPending: 0, supper: S.Invited, supperSpot: 0 });
    expect(isHomesteadProgress(words.slice(0, -1))).toBe(false);
    for (const missing of ["supper", "supperSpot"]) expect(homesteadIntent({ ...save, [missing]: undefined })).toBeUndefined();
    for (const bad of [{ market: 0 }, { story: { ...story, stage: Stage.Evolved } }, { supper: 999 }, { supperSpot: 1 }]) {
        expect(isHomesteadProgress(homesteadIntent({ ...save, ...bad })!)).toBe(false);
    }
});
