import { expect, test } from "bun:test";
import { BellAction as A, bellJournal, bellLead, bellSites, Clue, echoed, homeEcho } from "../../domain/bell";
import { regionLandmarks, Zone } from "../../domain/map";
import { species } from "../../domain/species";
import { Channel, DRY_BED, FARM_CHANNEL, Form, REED_BANK, Stage } from "../../domain/story";
import { routeTo, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import type { FarmClient } from "../../game/schema";
import { personalFixture } from "../fixtures/personal";
import { goOnline, openRoom, worldSave } from "./checkpoint-fixture";

const farm = { ...worldSave, discovered: 2 ** regionLandmarks.length - 1,
    story: { stage: Stage.Complete, channel: Channel.Farm, form: Form.Reedwake, experience: 1, proposal: Channel.Farm } };
type Site = { zone: number; tile: readonly [number, number] };
const landmark = (name: string) => regionLandmarks.find((site) => site.name === name)!;
const bellstilt = species.find(({ key }) => key === "bellstilt")!;
const knock: Site = { zone: Zone.Farm, tile: FARM_CHANNEL };
const reedBank: Site = { zone: Zone.Farm, tile: REED_BANK };
const dryBed: Site = { zone: Zone.Farm, tile: DRY_BED };
const beds = bellSites.find(({ key }) => key === "beds")!;
const gate = bellSites.find(({ key }) => key === "gate")!;

type Room = Awaited<ReturnType<typeof openRoom>>;

/** One seat in the room, moved and acted for the way the browser would, confirming each step. */
function seat(room: Room, client: () => FarmClient) {
    const snap = () => client().snapshot()!;
    const own = () => snap().players.find(({ slot }) => slot === snap().ownSlot)!;
    const at = (): ValleyPosition => ({ zone: own().zone, x: own().x, z: own().z });
    const act = (send: (player: FarmClient) => void) => { send(client()); room.tick(); };
    const route = (target: ValleyPosition) => {
        const { story, market, ferry, training } = snap();
        return routeTo(at(), target, valleyAccess(story, market, ferry, training.roster));
    };
    return {
        snap, at, act,
        lead: () => bellLead(snap().story, snap(), snap().ownSlot)!,
        journal: () => bellJournal(snap().story, snap()).join(" "),
        /** Walk onto a bell site, or onto the nearest walkable tile one cardinal step from it. */
        go({ zone, tile: [x, z] }: Site) {
            const targets = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dz]) => ({ zone, x: x + dx!, z: z + dz! }));
            const target = targets.find((tile) => route(tile));
            expect(target, `route to ${zone}:${x}:${z}`).toBeDefined();
            for (const [dx, dz] of route(target!)!) act((player) => player.move(dx, dz));
            expect(at()).toEqual(target!);
        },
    };
}

test("friends pair two calls at known landmarks and answer Iona after Continue", async () => {
    const room = await openRoom(farm, true);
    let checkpoint: unknown;
    try {
        const guestClient = await room.join();
        room.tick();
        const owner = seat(room, room.player), guest = seat(room, guestClient);
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        expect(owner.lead().text).toContain("One long knock from the farm beds");
        owner.go(knock);
        owner.act((player) => player.bellAction(A.Follow));
        expect(owner.lead().text).toContain("There used to be an answer");

        // One seat listens at the bellstone and hands off; the other watches Bellstilt to pair the calls.
        owner.go(landmark("The bellstone"));
        guest.go({ zone: bellstilt.zone!, tile: bellstilt.tile! });
        owner.act((player) => player.bellAction(A.Listen));
        expect(guest.lead().text).toContain("One long knock as the water rises");
        expect(owner.lead().text).toContain("Ask a friend");
        guest.act((player) => player.bellAction(A.Watch));
        for (const reader of [owner, guest]) expect(reader.lead().text).toMatch(/One long knock.*Two quick taps.*shuttered shrine/);

        for (const reader of [owner, guest]) reader.go(landmark("The shuttered shrine"));
        expect(owner.lead().options.map(({ label }) => label)).toContain("Trace the creek map");
        guest.act((player) => player.bellAction(A.Trace));
        expect(owner.lead().text).toContain("One line runs from the bellstone");
        owner.act((player) => player.bellAction(A.Read));
        for (const reader of [owner, guest]) {
            expect(reader.lead().text).toMatch(/keepers shut the gates.*creatures could cross.*answer never came/);
        }

        owner.go(reedBank);
        owner.act((player) => player.bellAction(A.Long));
        expect(guest.lead().text).toContain("Bellstilt stays still");
        owner.act((player) => player.bellAction(A.Quick));
        expect(guest.lead().text).toContain("Bellstilt echoes");
        expect(owner.lead().text).toMatch(/Iona can move the seedlings.*Nessa can warn travelers/);

        guest.act((player) => player.bellAction(A.Gate));
        expect(owner.lead().text).toContain("Nessa can warn travelers first");
        owner.act((player) => player.bellAction(A.Beds));
        expect(guest.lead().text).toContain("Iona can move the seedlings first");
        owner.go(beds);
        owner.act((player) => player.bellAction(A.HangBeds));
        expect(guest.lead().text).toContain("The bell hangs by the beds");
        owner.act((player) => player.bellAction(A.Call));
        expect(owner.lead().text).toContain("Leave it for a friend");
        expect(owner.lead().options).toEqual([]);
        expect(guest.lead().text).toContain("Answer from the garden");
        checkpoint = JSON.parse(room.writes.at(-1)!);
    } finally { room.close(); }

    // Restart the server and Continue by the beds; the open call waits for the returning friend.
    const later = await openRoom(checkpoint, true);
    try {
        later.tick();
        const guestClient = await later.join();
        later.tick();
        const owner = seat(later, later.player), guest = seat(later, guestClient);
        owner.act((player) => player.chooseAppearance(0));
        guest.act((player) => player.chooseAppearance(1));
        expect(owner.at()).toEqual({ zone: beds.zone, x: beds.tile[0], z: beds.tile[1] });
        expect(owner.lead().text).toContain("Answer from the garden");
        expect(owner.journal()).toMatch(/One long knock as the water rises.*Two quick taps.*keepers shut the gates/);
        expect(owner.journal()).toContain("One long knock still waits. Answer Iona from the garden.");

        guest.go(beds.reply);
        guest.act((player) => player.bellAction(A.Answer));
        expect(owner.journal()).toContain("Iona heard the answer. Reedwake repeated it at home: Tap, tap!");
        expect(owner.journal()).not.toContain("still waits");
        for (const reader of [owner, guest]) expect(reader.lead().text).toContain("Reedwake repeats the reply");
        expect(homeEcho(owner.snap().story, owner.snap())).toBe("Tap, tap!");

        owner.act((player) => player.bellAction(A.Call));
        expect(guest.lead().text).toContain("Answer from the garden");
        expect(homeEcho(owner.snap().story, owner.snap())).toBeUndefined();
        expect(owner.journal()).toContain("One long knock still waits.");
    } finally { later.close(); }
});

test("Go online carries Rainmantle’s gate call to a friend at the lookout", async () => {
    const solo = await openRoom({ ...farm, bellClues: echoed ^ Clue.Reply, bellSite: 0, callPending: 0,
        story: { ...farm.story, form: Form.Rainmantle, experience: 2 } }, true);
    let online: Room;
    try {
        solo.tick();
        const owner = seat(solo, solo.player);
        owner.act((player) => player.loadProfile(personalFixture({ crops: 3 })));
        owner.act((player) => player.chooseAppearance(0));
        owner.go(dryBed);
        owner.act((player) => player.bellAction(A.Quick));
        owner.act((player) => player.bellAction(A.Gate));
        owner.go(gate);
        owner.act((player) => player.bellAction(A.HangGate));
        owner.act((player) => player.bellAction(A.Call));
        expect(owner.lead().text).toContain("Leave it for a friend");
        online = await goOnline(solo);
    } finally { solo.close(); }

    try {
        const guestClient = await online.join();
        online.tick();
        const owner = seat(online, online.player), guest = seat(online, guestClient);
        guest.act((player) => player.chooseAppearance(1));
        expect(owner.at()).toEqual({ zone: gate.zone, x: gate.tile[0], z: gate.tile[1] });
        expect(owner.snap()).toMatchObject({ crops: 3, bellSite: gate.id, callPending: 1 });
        expect(guest.snap().crops).toBe(0);
        expect(guest.lead().text).toMatch(/Nessa: .*Answer from Willowbank’s Ferry lookout/);

        guest.go(landmark("Ferry lookout"));
        guest.act((player) => player.bellAction(A.Answer));
        for (const reader of [owner, guest]) {
            expect(reader.lead().text).toContain("Drip, drip! At Home Farm, Rainmantle repeats the reply. Nessa heard it.");
        }
        expect(JSON.parse(online.writes.at(-1)!)).toMatchObject({ bellClues: echoed | Clue.Answered, callPending: 0 });
    } finally { online.close(); }
});
