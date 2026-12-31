import { expect, test } from "bun:test";
import { createProgressSaver } from "../../client/net/progress";
import type { SavedProfile } from "../../client/storage/profile";
import { dishCount, DISHES } from "../../domain/dishes";
import { Ferry, ferryCrossings, ferrySites } from "../../domain/ferry-quest";
import { GARDEN_PLOTS, Zone } from "../../domain/map";
import { species } from "../../domain/species";
import { Channel, Form, IONA, Stage } from "../../domain/story";
import { SupperAction as A, supperJournal, supperLead, supperSeeds, SupperStep as S, supperWord } from "../../domain/supper";
import { Market } from "../../domain/valley-events";
import { addPacked } from "../../domain/valley-items";
import { routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { courtApproach } from "../../domain/willowbank";
import type { FarmClient } from "../../game/schema";
import { personalFixture } from "../fixtures/personal";
import { goOnline, openRoom, worldSave } from "./checkpoint-fixture";

const farm = { ...worldSave, market: Market.Open, ferry: Ferry.Creek, bellClues: 1, bellSite: 0, callPending: 0,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Rainmantle, experience: 2, proposal: Channel.Farm } };
const site = (zone: number, [x, z]: readonly [number, number]): ValleyPosition => ({ zone, x, z });
const cottage = site(Zone.Farm, [IONA[0], IONA[1] + 1]);
const court = site(Zone.Willowbank, courtApproach);
const creekLight = site(Zone.LanternReach, ferryCrossings.creek.from);
const nessa = site(ferrySites.nessa.zone, ferrySites.nessa.tile);
const ridgeLight = site(Zone.Willowbank, ferryCrossings.ridge.from);
const alder = site(ferrySites.alder.zone, ferrySites.alder.tile);
const tart = DISHES.findIndex(({ name }) => name === "Moonberry Tart");
const chowder = DISHES.findIndex(({ name }) => name === "Herb & Fish Chowder");
const bowl = addPacked(0, chowder, 1);
const bench = 1;

type Room = Awaited<ReturnType<typeof openRoom>>;

/** One seat in the room, moved and acted for the way the browser would, confirming each step. */
function seat(room: Room, client: () => FarmClient) {
    const snap = () => client().snapshot()!;
    const own = () => snap().players.find(({ slot }) => slot === snap().ownSlot)!;
    const at = (): ValleyPosition => ({ zone: own().zone, x: own().x, z: own().z });
    const act = (send: (player: FarmClient) => void) => { send(client()); room.tick(); };
    const marked = () => snap().showcase && snap().decor[snap().showcase!.slot];
    return {
        snap, at, act,
        lead: () => supperLead(snap(), at(), marked())?.text ?? "",
        journal: () => supperJournal(snap()).join(" "),
        go(target: ValleyPosition) {
            const { story, market, ferry, training } = snap();
            const path = routeTo(at(), target, valleyAccess(story, market, ferry, training.roster));
            expect(path, `route to ${JSON.stringify(target)}`).toBeDefined();
            for (const [dx, dz] of path!) act((player) => player.move(dx, dz));
            expect(at()).toEqual(target);
        },
        save(profile: SavedProfile, mode: "homestead" | "invite") {
            createProgressSaver(mode, profile, () => {}, () => {})(snap(), own());
        },
    };
}

test("two cooks offer chowder at once and only one gives up a bowl, then the reply, the spot and the tart follow", async () => {
    const room = await openRoom(farm, true);
    const saved: [SavedProfile, SavedProfile] = [{}, {}];
    let checkpoint: unknown;
    try {
        const guestClient = await room.join();
        room.tick();
        const owner = seat(room, room.player), guest = seat(room, guestClient);
        const mosskip = species.findIndex(({ key }) => key === "mosskip");
        owner.act((player) => player.loadProfile(personalFixture({ roster: { activeSlot: 0, entries: [{ species: mosskip, xp: 0, shiny: false }] } })));
        guest.act((player) => player.loadProfile(personalFixture({ dishBag: bowl, crops: 1 })));
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));

        owner.go(cottage);
        owner.act((player) => player.supperAction(A.Wish));
        for (const cook of [owner, guest]) {
            cook.go(court);
            expect(cook.snap().supper).toBe(S.Wish);
        }
        owner.act((player) => player.supperAction(A.Invite));
        expect(guest.snap().supper).toBe(S.Invited);

        // The scout checks the light while the grower gathers wild seeds and brings in a crop.
        guest.go(creekLight);
        owner.go(site(Zone.Farm, supperSeeds));
        owner.act((player) => player.forage());
        const [x, z] = GARDEN_PLOTS[0]!;
        owner.go(site(Zone.Farm, [x, z]));
        const plot = owner.snap().nearPlot;
        expect(plot).toBeGreaterThanOrEqual(0);
        for (const step of [(p: FarmClient) => p.plant(plot, 2), (p: FarmClient) => p.water(plot), (p: FarmClient) => p.harvestPlot(plot)]) owner.act(step);
        expect(owner.snap()).toMatchObject({ crops: 1, supper: S.Harvested });
        guest.act((player) => player.supperAction(A.Check));
        expect(guest.snap().supper).toBe(S.CheckedWithCrop);
        guest.go(nessa);
        guest.act((player) => player.supperAction(A.Ask));
        expect(owner.snap().supper).toBe(S.Ready);
        expect(owner.lead()).toContain("last boat");
        owner.act((player) => player.cook(chowder));
        expect(owner.snap().dishBag).toBe(bowl);

        // Both cooks offer a bowl on the same tick; the room charges exactly one of them.
        for (const cook of [owner, guest]) cook.go(court);
        room.player().supperAction(A.Bowl);
        guestClient().supperAction(A.Bowl);
        room.tick();
        for (const cook of [owner, guest]) {
            expect(cook.snap().supper).toBe(S.Bowl);
            expect(cook.lead()).toContain("Iona’s ribbon");
        }
        const bags = [owner.snap().dishBag, guest.snap().dishBag];
        expect([...bags].sort()).toEqual([0, bowl]);
        expect(bags.map((bag) => dishCount(bag, chowder)).reduce((a, b) => a + b)).toBe(1);
        owner.save(saved[0], "homestead");
        guest.save(saved[1], "invite");
        checkpoint = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    // Restart the server, Continue at the court, and let the guest rejoin with their own bag.
    const later = await openRoom(checkpoint, true);
    try {
        later.tick();
        const guestClient = await later.join();
        later.tick();
        const owner = seat(later, later.player), guest = seat(later, guestClient);
        owner.act((player) => player.loadProfile(saved[0].personal!));
        guest.act((player) => player.loadProfile(saved[1].personal!));
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        expect(owner.at()).toEqual(court);
        expect(guest.lead()).toContain("Collect Nessa’s reply");
        expect(guest.journal()).toMatch(/Ellis kept a seat.*Collect Nessa’s reply/);
        const bags = [owner.snap().dishBag, guest.snap().dishBag];

        guest.go(court);
        guest.act((player) => player.supperAction(A.Collect));
        guest.go(cottage);
        guest.act((player) => player.supperAction(A.Read));
        expect(owner.lead()).toContain("ribbon from the river");
        expect(owner.journal()).toContain("We read the reply with Iona at home.");

        // The guest marks a Garden Bench and proposes it; the owner confirms it on the tile.
        guest.act((player) => player.placeDecor(bench));
        const slot = guest.snap().decor.findIndex((word) => word !== 0);
        expect(slot).toBeGreaterThanOrEqual(0);
        const word = guest.snap().decor[slot]!;
        guest.act((player) => player.showDecor(slot, word));
        const spot = supperWord(guest.at().x, guest.at().z);
        guest.act((player) => player.supperAction(A.Propose, spot));
        expect(owner.lead()).toContain("Proposed: Home Farm");
        owner.go(site(Zone.Farm, [guest.at().x, guest.at().z]));
        owner.act((player) => player.supperAction(A.Confirm, spot));
        expect(owner.snap()).toMatchObject({ supper: S.Hosted, supperSpot: spot });
        expect(owner.journal()).toContain("Cook a Moonberry Tart");

        guest.act((player) => player.cook(tart));
        expect(dishCount(guest.snap().dishBag, tart)).toBe(1);
        guest.act((player) => player.supperAction(A.Tart));
        for (const cook of [owner, guest]) {
            expect(cook.snap().supper).toBe(S.Tart);
            expect(cook.lead()).toContain("Moonberry Tart for everyone");
        }
        expect(guest.snap().dishBag).toBe(bags[1]);
        expect(owner.journal()).toContain("Moonberry Tart for everyone");
    } finally { later.close(); }
});

test("Alder’s ridge reply comes home after Go online", async () => {
    const solo = await openRoom({ ...farm, ferry: Ferry.Ridge, supper: S.Harvested, supperSpot: 0 }, true);
    let online: Room;
    try {
        solo.tick();
        const owner = seat(solo, solo.player);
        owner.act((player) => player.loadProfile(personalFixture({ crops: 1, wood: 2 })));
        owner.act((player) => player.chooseAppearance(0));
        owner.go(ridgeLight);
        owner.act((player) => player.supperAction(A.Check));
        owner.go(alder);
        owner.act((player) => player.supperAction(A.Ask));
        expect(owner.lead()).toContain("One more cart");
        expect(owner.journal()).toMatch(/checked the ridge light.*Alder.*Save a bowl/);
        owner.act((player) => player.cook(chowder));
        expect(owner.snap().dishBag).toBe(bowl);
        owner.go(court);
        owner.act((player) => player.supperAction(A.Bowl));
        expect(owner.snap()).toMatchObject({ supper: S.Bowl, dishBag: 0 });
        online = await goOnline(solo);
    } finally { solo.close(); }

    try {
        const owner = seat(online, online.player);
        expect(owner.at()).toEqual(court);
        expect(owner.snap()).toMatchObject({ supper: S.Bowl, crops: 0, dishBag: 0, wood: 2 });
        expect(owner.lead()).toContain("Collect Alder’s reply");
        owner.act((player) => player.supperAction(A.Collect));
        owner.go(cottage);
        owner.act((player) => player.supperAction(A.Read));
        expect(owner.lead()).toMatch(/halfway up the ridge.*closer to the farm/);
        const spot = supperWord(cottage.x, cottage.z);
        owner.act((player) => player.supperAction(A.Propose, spot));
        expect(owner.lead()).toContain("for good");
        owner.act((player) => player.supperAction(A.Confirm, spot));
        expect(owner.lead()).toContain("Cook a Moonberry Tart");
        expect(JSON.parse(online.writes.at(-1)!)).toMatchObject({ supper: S.Hosted, supperSpot: spot });
    } finally { online.close(); }
});
