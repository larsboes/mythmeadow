import { expect, test } from "bun:test";
import { Ferry, ferryCrossings, ferrySites } from "../../domain/ferry-quest";
import { decodeHomestead, homesteadIntent, isHomesteadProgress } from "../../domain/homestead-save";
import { encodeDecor, Zone } from "../../domain/map";
import { Channel, Form, Stage } from "../../domain/story";
import { SupperAction as A, SupperStep as S, supperHarvest, supperJournal, supperLead, supperWord, validSupper, validSupperSpot, takeSupperAction } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { addPacked } from "../../domain/valley-items";
import { courtApproach } from "../../domain/willowbank";

const story = { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: 0 };
const start = { story, market: Market.Open, ferry: 0, supper: 0, supperSpot: 0 };
const court = { zone: Zone.Willowbank, x: courtApproach[0], z: courtApproach[1] };
const invited = { ...start, supper: S.Invited };
const ready = { ...start, ferry: Ferry.Creek, supper: S.Ready };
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
    expect(takeSupperAction(invited, court, bag, A.Bowl)).toBeUndefined();
    expect(takeSupperAction(ready, { ...court, zone: Zone.Farm }, bag, A.Bowl)).toBeUndefined();
    expect(takeSupperAction(ready, court, 1, A.Bowl)).toBeUndefined();
    const next = takeSupperAction(ready, court, bag, A.Bowl)!;
    expect(next).toMatchObject({ supper: S.Bowl, dishBag: addPacked(0, 1, 1) });
    expect(takeSupperAction({ ...ready, ...next }, court, bag, A.Bowl)).toBeUndefined();
});

test.each([
    { ferry: Ferry.Creek, zone: Zone.LanternReach, signal: ferryCrossings.creek.from, guest: ferrySites.nessa },
    { ferry: Ferry.Ridge, zone: Zone.Willowbank, signal: ferryCrossings.ridge.from, guest: ferrySites.alder },
])("harvest before or after checking ferry $ferry and finding the keeper", ({ ferry, zone, signal, guest }) => {
    const light = { zone, x: signal[0], z: signal[1] };
    const worker = { zone: guest.zone, x: guest.tile[0], z: guest.tile[1] };
    expect(supperLead(invited)?.text).toContain("Finish The Ferry Light first");
    expect(takeSupperAction(invited, light, bag, A.Check)).toBeUndefined();
    expect(validSupper({ ...invited, supper: S.Checked })).toBe(false);
    for (const harvestAt of [0, 1, 2]) {
        let state = { ...invited, ferry, supper: Number(S.Invited) };
        if (harvestAt === 0) state.supper = supperHarvest(state.supper);
        expect(takeSupperAction(state, worker, bag, A.Check)).toBeUndefined();
        state.supper = takeSupperAction(state, light, bag, A.Check)!.supper;
        if (harvestAt === 1) state.supper = supperHarvest(state.supper);
        expect(takeSupperAction(state, light, bag, A.Ask)).toBeUndefined();
        state.supper = takeSupperAction(state, worker, bag, A.Ask)!.supper;
        if (harvestAt === 2) state.supper = supperHarvest(state.supper);
        expect(state.supper).toBe(S.Ready);
        expect(supperHarvest(state.supper)).toBe(S.Ready);
        expect(supperLead(state)?.text).toContain(guest.name);
    }
});

test.each([[Ferry.Creek, "Nessa"], [Ferry.Ridge, "Alder"]] as const)("a reply follows route %i from the court to Iona", (ferry, keeper) => {
    const state = { ...ready, ferry, supper: Number(S.Bowl) };
    const home = { zone: Zone.Farm, x: 2, z: 4 };
    expect(supperJournal(state).at(-1)).toContain(`Collect ${keeper}’s reply`);
    expect(takeSupperAction(state, home, bag, A.Collect)).toBeUndefined();
    expect(takeSupperAction(state, home, bag, A.Read)).toBeUndefined();
    state.supper = takeSupperAction(state, court, bag, A.Collect)!.supper;
    expect(supperJournal(state).at(-1)).toContain("Read it with Iona");
    expect(takeSupperAction(state, court, bag, A.Read)).toBeUndefined();
    state.supper = takeSupperAction(state, home, bag, A.Read)!.supper;
    expect(supperJournal(state).join(" ")).toMatch(/saved a bowl.*read the reply.*closer to the farm/);
});

test("the journal separates completed jobs from what still waits", () => {
    const journal = (supper: number) => supperJournal({ ...ready, supper }).join(" ");
    expect(journal(S.Wish)).toContain("Tell Ellis Vale");
    expect(journal(S.Invited)).toMatch(/harvest any crop.*Check the creek light/);
    expect(journal(S.Harvested)).toMatch(/brought in a crop.*Check the creek light/);
    expect(journal(S.Checked)).toMatch(/checked the creek light.*harvest any crop.*Ask Nessa/);
    expect(journal(S.Guest)).toMatch(/Nessa was still at work.*harvest any crop/);
    expect(journal(S.Ready)).toMatch(/Nessa was still at work.*Save a bowl/);
    expect(journal(S.Collected)).toMatch(/picked up Nessa’s reply.*Read it with Iona/);
    expect(journal(S.Read)).toContain("Choose a supper spot");
});

test("a proposal is local, replaceable and not a journal outcome", () => {
    const home = { zone: Zone.Farm, x: 3, z: 4 };
    const spot = supperWord(3, 4), other = supperWord(4, 4);
    const state = { ...ready, supper: S.Read };
    for (const word of [0, -1, 0.5, 0xffffffff, supperWord(2, 3), supperWord(8, 6), supperWord(36, 0)]) {
        expect(validSupperSpot(word)).toBe(false);
    }
    expect(takeSupperAction(state, court, 0, A.Propose, spot)).toBeUndefined();
    expect(takeSupperAction(state, home, 0, A.Propose, other, encodeDecor(0, 4, 4))).toBeUndefined();
    const proposal = takeSupperAction(state, home, 0, A.Propose, other, encodeDecor(1, 4, 4))!;
    expect(proposal.supperProposal).toBe(other);
    const pending = { ...state, ...proposal };
    expect(supperJournal(pending)).toEqual(supperJournal(state));
    expect(takeSupperAction(pending, home, 0, A.Confirm, spot)).toBeUndefined();
    expect(takeSupperAction(pending, court, 0, A.Confirm, other)).toBeUndefined();
    const replacing = takeSupperAction(pending, home, 0, A.Propose, spot)!;
    const hosted = takeSupperAction({ ...pending, ...replacing }, home, 0, A.Confirm, spot)!;
    expect(hosted).toMatchObject({ supper: S.Hosted, supperSpot: spot, supperProposal: 0 });
    const party = { ...state, ...hosted };
    expect(validSupper(party)).toBe(true);
    expect(validSupper({ ...party, supperSpot: 0 })).toBe(false);
    expect(takeSupperAction(party, home, bag, A.Tart)).toBeUndefined();
    expect(takeSupperAction(party, court, 1, A.Tart)).toBeUndefined();
    const tart = takeSupperAction(party, home, 2, A.Tart)!;
    expect(tart).toMatchObject({ supper: S.Tart, supperSpot: spot, dishBag: 1 });
    expect(takeSupperAction({ ...party, ...tart }, home, 1, A.Tart)).toBeUndefined();
    expect(supperJournal({ ...party, ...tart }).at(-1)).toContain("Moonberry Tart for everyone");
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
